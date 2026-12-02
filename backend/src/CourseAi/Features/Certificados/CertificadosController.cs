using System.Security.Cryptography;
using CourseAi.Features.Contas;
using CourseAi.Fila;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace CourseAi.Features.Certificados;

public sealed record EmitirCertificadoRequest(string? NomeCompleto);

[ApiController]
public sealed class CertificadosController(NpgsqlDataSource dataSource) : ControllerBase
{
    private sealed record LinhaEstado(
        Guid InscricaoId, DateTime? ConcluidaEm, string? NomeCertificado,
        Guid? CertificadoId, string? Codigo, Guid? ArquivoId, string? ArquivoStatus);

    /// <summary>Estado do certificado do usuário logado neste curso.</summary>
    [HttpGet("api/cursos/{cursoId:guid}/certificado")]
    public async Task<IActionResult> Estado(Guid cursoId, CancellationToken ct)
    {
        var linha = await ObterEstado(cursoId, ct);
        return Ok(Montar(linha));
    }

    /// <summary>
    /// Emite o certificado (curso 100% concluído). Na primeira emissão pede o nome completo, que fica salvo no perfil.
    /// O nome gravado no certificado não muda depois de emitido.
    /// </summary>
    [HttpPost("api/cursos/{cursoId:guid}/certificado")]
    public async Task<IActionResult> Emitir(Guid cursoId, EmitirCertificadoRequest request, CancellationToken ct)
    {
        var linha = await ObterEstado(cursoId, ct);
        if (linha?.ConcluidaEm is null)
            return Problema(StatusCodes.Status409Conflict, "Conclua todas as aulas do curso para emitir o certificado.");
        if (linha.CertificadoId is not null) return Ok(Montar(linha));

        var nome = string.IsNullOrWhiteSpace(request.NomeCompleto) ? linha.NomeCertificado : request.NomeCompleto.Trim();
        if (string.IsNullOrWhiteSpace(nome) || nome.Length < 5 || !nome.Contains(' ') || nome.Length > 160)
            return Problema(StatusCodes.Status400BadRequest, "Informe seu nome completo (nome e sobrenome) para o certificado.");

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        await conexao.ExecuteAsync(
            "UPDATE courseai.usuario SET nome_certificado = @Nome, atualizado_em = now() WHERE id = @UsuarioId",
            new { Nome = nome, UsuarioId = User.IdUsuario() }, transacao);

        var certificadoId = Guid.CreateVersion7();
        var inseridos = await conexao.ExecuteAsync("""
            INSERT INTO courseai.certificado (id, inscricao_id, codigo_verificacao, nome_aluno, titulo_curso, horas, temas)
            SELECT @Id, @InscricaoId, @Codigo, @Nome, c.titulo,
                   greatest(round(c.minutos_estimados / 30.0) / 2, 0.5),
                   ARRAY(SELECT m.titulo FROM courseai.modulo m WHERE m.curso_id = c.id ORDER BY m.ordem)
            FROM courseai.curso c WHERE c.id = @CursoId
            ON CONFLICT (inscricao_id) DO NOTHING
            """, new { Id = certificadoId, linha.InscricaoId, Codigo = NovoCodigo(), Nome = nome, CursoId = cursoId }, transacao);

        if (inseridos > 0)
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarCertificado, certificadoId,
                $"{TiposJob.GerarCertificado}:{certificadoId}", Prioridades.Usuario, transacao: transacao);

        await transacao.CommitAsync(ct);
        return Ok(Montar(await ObterEstado(cursoId, ct)));
    }

    /// <summary>Verificação pública de autenticidade pelo código impresso no certificado.</summary>
    [HttpGet("api/certificados/verificar/{codigo}")]
    [AllowAnonymous]
    public async Task<IActionResult> Verificar(string codigo, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var certificado = await conexao.QuerySingleOrDefaultAsync("""
            SELECT codigo_verificacao AS "codigo", nome_aluno AS "nomeAluno", titulo_curso AS "tituloCurso",
                   horas, temas, emitido_em AS "emitidoEm"
            FROM courseai.certificado WHERE codigo_verificacao = @Codigo
            """, new { Codigo = codigo.Trim().ToUpperInvariant() });
        return certificado is null ? NotFound() : Ok(certificado);
    }

    private async Task<LinhaEstado?> ObterEstado(Guid cursoId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleOrDefaultAsync<LinhaEstado>("""
            SELECT i.id AS inscricao_id, i.concluida_em, u.nome_certificado,
                   ce.id AS certificado_id, ce.codigo_verificacao AS codigo, ce.arquivo_id, a.status AS arquivo_status
            FROM courseai.inscricao i
            JOIN courseai.usuario u ON u.id = i.usuario_id
            LEFT JOIN courseai.certificado ce ON ce.inscricao_id = i.id
            LEFT JOIN courseai.arquivo a ON a.id = ce.arquivo_id
            WHERE i.curso_id = @CursoId AND i.usuario_id = @UsuarioId AND i.cancelada_em IS NULL
            """, new { CursoId = cursoId, UsuarioId = User.IdUsuario() });
    }

    private static object Montar(LinhaEstado? l) => new
    {
        disponivel = l?.ConcluidaEm is not null,
        emitido = l?.CertificadoId is not null,
        status = l?.CertificadoId is null ? "nenhum" : l.ArquivoStatus == "pronto" ? "pronto" : "gerando",
        codigo = l?.Codigo,
        url = l?.ArquivoStatus == "pronto" ? $"/api/arquivos/{l.ArquivoId}" : null,
        nomeSalvo = l?.NomeCertificado,
    };

    /// <summary>Código curto e legível, sem caracteres ambíguos (0/O, 1/I): CAI-7F3K-92QD.</summary>
    private static string NovoCodigo()
    {
        const string alfabeto = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
        var c = RandomNumberGenerator.GetItems<char>(alfabeto, 8);
        return $"CAI-{new string(c, 0, 4)}-{new string(c, 4, 4)}";
    }

    private ObjectResult Problema(int status, string titulo) =>
        StatusCode(status, new ProblemDetails { Status = status, Title = titulo });
}
