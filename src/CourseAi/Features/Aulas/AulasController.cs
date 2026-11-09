using System.Text.Json;
using CourseAi.Features.Caderno;
using CourseAi.Features.Contas;
using CourseAi.Features.Cursos;
using CourseAi.Fila;
using CourseAi.Geracao.Audio;
using CourseAi.Geracao.Professor;
using Dapper;
using CourseAi.Infra.Tts;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Features.Aulas;

public sealed record AulaVizinha(Guid Id, string Titulo);

public sealed record AulaResponse(
    Guid Id, string Titulo, string? Objetivo, string Status, JsonElement? Conteudo, int MinutosEstimados, bool Concluida,
    Guid CursoId, string CursoTitulo, int ModuloOrdem, string ModuloTitulo,
    AulaVizinha? Anterior, AulaVizinha? Proxima, int Percentual, string? AudioUrl, JsonElement? AudioMarcas, bool ImagensPendentes, string? Erro,
    string? ArquivoPraticaUrl);

[ApiController]
[Route("api/aulas")]
public sealed partial class AulasController(
    NpgsqlDataSource dataSource, RepositorioCursos cursos, RepositorioCaderno caderno, ServicoProfessor professor,
    ServicoAudio audio, IOptions<OpcoesTts> opcoesTts, ILogger<AulasController> logger) : ControllerBase
{
    private sealed record LinhaAula(
        Guid Id, string Titulo, string Status, string? Conteudo, int MinutosEstimados, int VersaoConteudo,
        Guid CursoId, string CursoTitulo, int ModuloOrdem, string ModuloTitulo, Guid? AudioArquivoId, string? Objetivo, string? Erro, string? AudioMarcas,
        Guid? ArquivoPraticaId, string? Voz);

    private sealed record LinhaOrdem(Guid Id, string Titulo, Guid ModuloId, string Status, int VersaoConteudo, bool Concluida);

    /// <summary>
    /// Abre a aula. Se o conteúdo ainda não existe, enfileira a geração (prioridade máxima) e devolve
    /// status "gerando"; o frontend consulta de novo até ficar "pronta". Também pré-carrega a próxima aula.
    /// </summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Abrir(Guid id, [FromQuery] bool tentarDeNovo, CancellationToken ct)
    {
        var acesso = await VerificarAcesso(id, ct);
        if (acesso.Erro is not null) return acesso.Erro;
        var (aula, ordem, contexto, inscricaoId) = (acesso.Aula!, acesso.Ordem!, acesso.Contexto!, acesso.InscricaoId);

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var gestor = contexto.EhDono || contexto.EhAdmin;
        var indice = ordem.FindIndex(a => a.Id == id);
        var proxima = indice + 1 < ordem.Count ? ordem[indice + 1] : null;

        // Aula que falhou não volta para a fila sozinha (evita um ciclo infinito de tentativas):
        // só quando o usuário pede "Tentar novamente".
        var falhou = aula.Status == "falhou" && !tentarDeNovo;
        if (aula.Status != "pronta" && gestor && !falhou)
        {
            if (aula.Status == "falhou")
                await conexao.ExecuteAsync("UPDATE courseai.aula SET status = 'pendente', erro = NULL WHERE id = @id", new { id });
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarAula, id, FilaJobs.ChaveAula(id, aula.VersaoConteudo), Prioridades.Usuario, reativarConcluido: true);
        }

        if (proxima is not null && proxima.Status != "pronta" && gestor)
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarAula, proxima.Id, FilaJobs.ChaveAula(proxima.Id, proxima.VersaoConteudo), Prioridades.PreCarga, reativarConcluido: true);

        var percentual = 0;
        if (inscricaoId is { } inscricao)
            percentual = await conexao.ExecuteScalarAsync<int>(
                "UPDATE courseai.inscricao SET ultima_aula_id = @AulaId WHERE id = @Inscricao RETURNING percentual",
                new { AulaId = id, Inscricao = inscricao });

        var status = aula.Status == "pronta" ? "pronta" : !gestor ? "indisponivel" : falhou ? "falhou" : "gerando";
        var anterior = indice > 0 ? ordem[indice - 1] : null;

        var (conteudo, imagensPendentes) = aula.Conteudo is null ? (null, false) : await ResolverImagens(conexao, aula.Conteudo);
        var audioUrl = aula.AudioArquivoId is { } audioId
                       && await conexao.ExecuteScalarAsync<string>("SELECT status FROM courseai.arquivo WHERE id = @audioId", new { audioId }) == "pronto"
            ? $"/api/arquivos/{audioId}" : null;

        return Ok(new AulaResponse(
            aula.Id, aula.Titulo, aula.Objetivo, status, conteudo,
            aula.MinutosEstimados, ordem[indice].Concluida,
            aula.CursoId, aula.CursoTitulo, aula.ModuloOrdem, aula.ModuloTitulo,
            anterior is null ? null : new AulaVizinha(anterior.Id, anterior.Titulo),
            proxima is null ? null : new AulaVizinha(proxima.Id, proxima.Titulo),
            percentual, audioUrl, audioUrl is null ? null : Marcas(aula.AudioMarcas), imagensPendentes, falhou ? "Não foi possível escrever esta aula agora." : null,
            aula.ArquivoPraticaId is { } pratica ? $"/api/arquivos/{pratica}" : null));
    }

    /// <summary>
    /// Áudio da aula (Kokoro). Se ainda não existe, enfileira a geração e devolve "gerando".
    /// Se a última tentativa falhou (ex.: Kokoro desligado), devolve "falhou"; <c>?tentarDeNovo=true</c> reenfileira.
    /// </summary>
    [HttpGet("{id:guid}/audio")]
    public async Task<IActionResult> Audio(Guid id, [FromQuery] bool tentarDeNovo, CancellationToken ct)
    {
        var acesso = await VerificarAcesso(id, ct);
        if (acesso.Erro is not null) return acesso.Erro;
        var aula = acesso.Aula!;
        if (aula.Status != "pronta") return Problema(StatusCodes.Status409Conflict, "A aula ainda não está pronta.");

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        if (aula.AudioArquivoId is { } audioId
            && await conexao.ExecuteScalarAsync<string>("SELECT status FROM courseai.arquivo WHERE id = @audioId", new { audioId }) == "pronto")
            return Ok(new { status = "pronto", url = $"/api/arquivos/{audioId}", marcas = Marcas(aula.AudioMarcas) });

        var chave = FilaJobs.ChaveAudioAula(id, aula.VersaoConteudo);
        var job = await conexao.QuerySingleOrDefaultAsync<(string Status, string? Erro)?>(
            "SELECT status, erro FROM courseai.job WHERE chave_idempotencia = @chave", new { chave });
        if (job is { Status: "falhou" } j && !tentarDeNovo)
            return Ok(new { status = "falhou", erro = j.Erro });

        // Aqui já se sabe que não há áudio pronto: um job "concluído" é de um áudio que deixou de valer (removido ou
        // refeito), então volta para a fila. O handler é idempotente: se o áudio aparecer no meio-tempo, não faz nada.
        await FilaJobs.Enfileirar(conexao, TiposJob.GerarAudioAula, id, chave, Prioridades.Usuario, maxTentativas: 2, reativarConcluido: true);
        return Ok(new { status = "gerando" });
    }

    /// <summary>
    /// "Ouvir" um item de vocabulário, pronúncia ou diálogo: a leitura do item na voz do curso (gerada na primeira vez e
    /// guardada). Só itens com "leitura"; o texto vem da aula, nunca do pedido.
    /// </summary>
    [HttpGet("{id:guid}/ouvir/{bloco:int}/{item:int}")]
    public async Task<IActionResult> Ouvir(Guid id, int bloco, int item, CancellationToken ct)
    {
        var acesso = await VerificarAcesso(id, ct);
        if (acesso.Erro is not null) return acesso.Erro;
        if (acesso.Aula!.Conteudo is not { } conteudo || ServicoAudio.LeituraDoItem(conteudo, bloco, item) is not { } leitura)
            return Problema(StatusCodes.Status404NotFound, "Este item não tem áudio.");

        try
        {
            var caminho = await audio.AudioDaLeitura(leitura, opcoesTts.Value.VozDoCurso(acesso.Aula.Voz), ct);
            // Revalida sempre (a resposta é 304 enquanto for o mesmo arquivo): se o dono trocar a voz do curso, o
            // navegador não fica com a voz antiga guardada.
            Response.Headers.CacheControl = "private, no-cache";
            return PhysicalFile(caminho, "audio/ogg", enableRangeProcessing: true);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Não foi possível gerar o áudio do item {Bloco}/{Item} da aula {Aula}", bloco, item, id);
            return Problema(StatusCodes.Status503ServiceUnavailable, "O áudio não está disponível agora.");
        }
    }

    private static JsonElement? Marcas(string? json) => json is null ? null : JsonDocument.Parse(json).RootElement.Clone();

    /// <summary>Troca o id do arquivo de cada bloco "imagem" pela URL, quando a imagem já estiver pronta.</summary>
    private static async Task<(JsonElement? Conteudo, bool Pendentes)> ResolverImagens(NpgsqlConnection conexao, string conteudoJson)
    {
        var raiz = System.Text.Json.Nodes.JsonNode.Parse(conteudoJson)!;
        var blocos = raiz["blocos"]!.AsArray().Where(b => b?["arquivo_id"] is not null).ToList();
        var pendentes = false;

        if (blocos.Count > 0)
        {
            var ids = blocos.Select(b => Guid.Parse(b!["arquivo_id"]!.GetValue<string>())).ToArray();
            var status = (await conexao.QueryAsync<(Guid Id, string Status)>(
                "SELECT id, status FROM courseai.arquivo WHERE id = ANY(@ids)", new { ids })).ToDictionary(x => x.Id, x => x.Status);

            foreach (var bloco in blocos)
            {
                var id = Guid.Parse(bloco!["arquivo_id"]!.GetValue<string>());
                var s = status.GetValueOrDefault(id, "falhou");
                if (s == "pronto") bloco["url"] = $"/api/arquivos/{id}";
                pendentes |= s is "pendente" or "processando";
            }
        }

        return (JsonDocument.Parse(raiz.ToJsonString()).RootElement.Clone(), pendentes);
    }

    /// <summary>Marca a aula como concluída e recalcula o progresso do curso.</summary>
    [HttpPost("{id:guid}/concluir")]
    public async Task<IActionResult> Concluir(Guid id, CancellationToken ct)
    {
        var acesso = await VerificarAcesso(id, ct);
        if (acesso.Erro is not null) return acesso.Erro;
        if (acesso.InscricaoId is not { } inscricaoId)
            return Problema(StatusCodes.Status403Forbidden, "Inscreva-se no curso para registrar seu progresso.");
        if (acesso.Aula!.Status != "pronta")
            return Problema(StatusCodes.Status409Conflict, "A aula ainda não está pronta.");

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        await conexao.ExecuteAsync("""
            INSERT INTO courseai.progresso_aula (inscricao_id, aula_id) VALUES (@InscricaoId, @AulaId)
            ON CONFLICT DO NOTHING
            """, new { InscricaoId = inscricaoId, AulaId = id }, transacao);

        var concluidas = await conexao.ExecuteScalarAsync<int>(
            "SELECT count(*) FROM courseai.progresso_aula WHERE inscricao_id = @InscricaoId", new { InscricaoId = inscricaoId }, transacao);
        var percentual = RegrasProgresso.Percentual(concluidas, acesso.Ordem!.Count);

        await conexao.ExecuteAsync("""
            UPDATE courseai.inscricao SET percentual = @Percentual,
                   concluida_em = CASE WHEN @Percentual = 100 THEN coalesce(concluida_em, now()) ELSE NULL END
            WHERE id = @InscricaoId
            """, new { Percentual = percentual, InscricaoId = inscricaoId }, transacao);

        await transacao.CommitAsync(ct);

        var indice = acesso.Ordem.FindIndex(a => a.Id == id);
        var proxima = indice + 1 < acesso.Ordem.Count ? acesso.Ordem[indice + 1].Id : (Guid?)null;
        return Ok(new { percentual, cursoConcluido = percentual == 100, proximaAulaId = proxima });
    }

    private sealed record Acesso(
        IActionResult? Erro, LinhaAula? Aula = null, List<LinhaOrdem>? Ordem = null, ContextoCurso? Contexto = null, Guid? InscricaoId = null);

    /// <summary>Aula existe, usuário pode ver o curso (inscrito, dono ou admin) e o módulo está liberado.</summary>
    private async Task<Acesso> VerificarAcesso(Guid aulaId, CancellationToken ct)
    {
        LinhaAula? aula;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            aula = await conexao.QuerySingleOrDefaultAsync<LinhaAula>("""
                SELECT a.id, a.titulo, a.status, a.conteudo_json::text AS conteudo, a.minutos_estimados, a.versao_conteudo,
                       c.id AS curso_id, c.titulo AS curso_titulo, m.ordem AS modulo_ordem, m.titulo AS modulo_titulo,
                       a.audio_arquivo_id, a.plano_json->>'objetivo' AS objetivo, a.erro, a.audio_marcas::text AS audio_marcas,
                       c.arquivo_pratica_id, c.voz
                FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id JOIN courseai.curso c ON c.id = m.curso_id
                WHERE a.id = @AulaId
                """, new { AulaId = aulaId });
        }
        if (aula is null) return new Acesso(NotFound());

        var dados = await cursos.ObterContexto(aula.CursoId, User.IdUsuario(), User.EhAdmin(), ct);
        if (dados is not { } d || !PermissoesCurso.PodeVer(d.Contexto)) return new Acesso(NotFound());
        // Revisor: admin no próprio curso ou num curso da plataforma (abre qualquer aula, sem inscrição nem cadeado).
        var revisor = d.Contexto.EhAdmin && (d.Contexto.EhDono || d.Contexto.DaPlataforma);
        if (d.Contexto.SomenteLeitura)
            return new Acesso(Problema(StatusCodes.Status403Forbidden,
                "Curso de outra pessoa: o administrador tem acesso somente de leitura. Use Inspecionar para ver o conteúdo."));
        if (!d.Contexto.Inscrito && !d.Contexto.EhDono && !revisor)
            return new Acesso(Problema(StatusCodes.Status403Forbidden, "Inscreva-se no curso para acessar as aulas."));

        List<LinhaOrdem> ordem;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            ordem = (await conexao.QueryAsync<LinhaOrdem>("""
                SELECT a.id, a.titulo, a.modulo_id, a.status, a.versao_conteudo,
                       EXISTS (SELECT 1 FROM courseai.progresso_aula p WHERE p.inscricao_id = @InscricaoId AND p.aula_id = a.id) AS concluida
                FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
                WHERE m.curso_id = @CursoId ORDER BY m.ordem, a.ordem
                """, new { aula.CursoId, d.InscricaoId })).ToList();
        }

        var modulos = ordem.GroupBy(a => a.ModuloId).Select(g => (IReadOnlyList<Guid>)g.Select(a => a.Id).ToList()).ToList();
        var liberados = RegrasProgresso.ModulosLiberados(modulos, ordem.Where(a => a.Concluida).Select(a => a.Id).ToHashSet());
        var indiceModulo = modulos.FindIndex(m => m.Contains(aulaId));
        if (!liberados[indiceModulo] && !revisor)
            return new Acesso(Problema(StatusCodes.Status403Forbidden, "Conclua o módulo anterior para liberar esta aula."));

        return new Acesso(null, aula, ordem, d.Contexto, d.InscricaoId);
    }

    private ObjectResult Problema(int status, string titulo) =>
        StatusCode(status, new ProblemDetails { Status = status, Title = titulo });
}
