using CourseAi.Features.Contas;
using CourseAi.Features.Cursos;
using CourseAi.Infra.Armazenamento;
using Dapper;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;
using Npgsql;

namespace CourseAi.Features.Arquivos;

/// <summary>Serve os arquivos gerados, respeitando quem pode ver cada tipo.</summary>
[ApiController]
[Route("api/arquivos")]
public sealed class ArquivosController(
    RepositorioArquivos arquivos, RepositorioCursos cursos, NpgsqlDataSource dataSource) : ControllerBase
{
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Baixar(Guid id, CancellationToken ct)
    {
        var arquivo = await arquivos.Obter(id, ct);
        if (arquivo is not { Status: "pronto" } || !await PodeAcessar(arquivo, ct)) return NotFound();

        var conteudo = await arquivos.AbrirConteudo(arquivo, ct);
        if (conteudo is null) return NotFound();

        // O id muda a cada geração, então o conteúdo de um id nunca muda: cache longo e privado.
        Response.Headers[HeaderNames.CacheControl] = "private, max-age=31536000, immutable";
        // PDF, audiolivro e certificado saem com o título do curso no nome (antes: "curso.pdf" para todos).
        var titulo = arquivo.Tipo is TiposArquivo.Pdf or TiposArquivo.Audiolivro or TiposArquivo.Certificado
            ? await TituloDoArquivo(arquivo, ct) : null;
        var nome = arquivo.Tipo switch
        {
            TiposArquivo.Pdf => NomeArquivo(titulo, "curso", ".pdf"),
            TiposArquivo.Audiolivro => NomeArquivo(titulo is null ? null : $"{titulo} (audiolivro)", "audiolivro", ".ogg"),
            TiposArquivo.Certificado => NomeArquivo(titulo is null ? null : $"Certificado - {titulo}", "certificado", ".pdf"),
            TiposArquivo.ArquivoPratica => arquivo.Prompt ?? "arquivo-de-pratica.xlsx",
            _ => null,
        };
        return nome is null
            ? File(conteudo, arquivo.Mime ?? "application/octet-stream", enableRangeProcessing: true)
            : File(conteudo, arquivo.Mime ?? "application/octet-stream", nome, enableRangeProcessing: true);
    }

    /// <summary>Título do curso do arquivo (o certificado chega ao curso pela inscrição).</summary>
    private async Task<string?> TituloDoArquivo(ArquivoDb arquivo, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.ExecuteScalarAsync<string?>("""
            SELECT c.titulo FROM courseai.curso c
            WHERE c.id = @CursoId
               OR c.id = (SELECT i.curso_id FROM courseai.certificado ce JOIN courseai.inscricao i ON i.id = ce.inscricao_id
                          WHERE ce.arquivo_id = @ArquivoId)
            LIMIT 1
            """, new { arquivo.CursoId, ArquivoId = arquivo.Id });
    }

    /// <summary>"Track day no Nürburgring: pilote…" → "Track day no Nürburgring - pilote….pdf" (sem caracteres proibidos em nomes de arquivo).</summary>
    public static string NomeArquivo(string? titulo, string padrao, string extensao)
    {
        if (string.IsNullOrWhiteSpace(titulo)) return padrao + extensao;
        var limpo = titulo.Replace(": ", " - ");
        foreach (var c in "\\/:*?\"<>|") limpo = limpo.Replace(c.ToString(), "");
        limpo = string.Join(' ', limpo.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)).Trim(' ', '.');
        if (limpo.Length > 120) limpo = limpo[..120].TrimEnd();
        return (limpo.Length == 0 ? padrao : limpo) + extensao;
    }

    private async Task<bool> PodeAcessar(ArquivoDb arquivo, CancellationToken ct)
    {
        var usuarioId = User.IdUsuario();

        if (arquivo.Tipo == TiposArquivo.Certificado)
        {
            await using var conexao = await dataSource.OpenConnectionAsync(ct);
            return await conexao.ExecuteScalarAsync<bool>("""
                SELECT EXISTS (SELECT 1 FROM courseai.certificado c JOIN courseai.inscricao i ON i.id = c.inscricao_id
                               WHERE c.arquivo_id = @ArquivoId AND i.usuario_id = @UsuarioId)
                """, new { ArquivoId = arquivo.Id, UsuarioId = usuarioId });
        }

        if (arquivo.CursoId is not { } cursoId) return false;
        var dados = await cursos.ObterContexto(cursoId, usuarioId, User.EhAdmin(), ct);
        if (dados is not { } d || !PermissoesCurso.PodeVer(d.Contexto)) return false;

        // PDF e audiolivro: só quem pode baixar (dono/admin). Capa, imagens, áudio de aula e arquivo de prática: quem vê o curso.
        return arquivo.Tipo is not (TiposArquivo.Pdf or TiposArquivo.Audiolivro)
               || PermissoesCurso.Calcular(d.Contexto).Contains(Acoes.BaixarPdf);
    }
}
