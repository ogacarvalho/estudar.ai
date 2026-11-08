using System.Text.Json;
using System.Text.Json.Nodes;
using CourseAi.Geracao;
using CourseAi.Geracao.Aula;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using CourseAi.Geracao.Roteiro;
using Dapper;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Fila.Handlers;

/// <summary>Etapa 3: escreve o conteúdo de uma aula em blocos (docs/GERACAO.md §5).</summary>
public sealed class GerarAulaHandler(
    NpgsqlDataSource dataSource, IClienteIa ia, RepositorioGeneros generos,
    ServicoOrcamento orcamento, IOptions<OpcoesIa> opcoes, ILogger<GerarAulaHandler> logger) : IHandlerJob
{
    public string Tipo => TiposJob.GerarAula;

    private sealed record AulaParaGerar(
        Guid Id, string Titulo, string Status, string PlanoJson, int OrdemGlobal,
        Guid CursoId, string CursoStatus, string RoteiroJson, Guid GeneroId, string ModuloTitulo, string? ConfigIa);

    public async Task Executar(JobDb job, CancellationToken ct)
    {
        AulaParaGerar? aula;
        List<string> titulos;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            aula = await conexao.QuerySingleOrDefaultAsync<AulaParaGerar>("""
                SELECT a.id, a.titulo, a.status, a.plano_json::text AS plano_json,
                       (SELECT count(*) FROM courseai.aula a2 JOIN courseai.modulo m2 ON m2.id = a2.modulo_id
                        WHERE m2.curso_id = m.curso_id AND (m2.ordem, a2.ordem) < (m.ordem, a.ordem))::int AS ordem_global,
                       c.id AS curso_id, c.status AS curso_status, c.roteiro_json::text AS roteiro_json, c.genero_id,
                       m.titulo AS modulo_titulo, c.config_ia::text AS config_ia
                FROM courseai.aula a
                JOIN courseai.modulo m ON m.id = a.modulo_id
                JOIN courseai.curso c ON c.id = m.curso_id
                WHERE a.id = @AlvoId
                """, new { job.AlvoId });
            if (aula is null || aula.Status == "pronta" || aula.CursoStatus == "arquivado") return;

            titulos = (await conexao.QueryAsync<string>("""
                SELECT a.titulo FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
                WHERE m.curso_id = @CursoId ORDER BY m.ordem, a.ordem
                """, new { aula.CursoId })).ToList();

            await conexao.ExecuteAsync("UPDATE courseai.aula SET status = 'gerando', erro = NULL WHERE id = @Id", new { aula.Id });
        }

        if (!await orcamento.Cabe(aula.CursoId, Etapas.Aula, ct))
            throw new ErroIaException("Orçamento do curso esgotado.", permanente: true);

        var genero = await generos.Obter(aula.GeneroId, ct);
        var plano = JsonSerializer.Deserialize<AulaRoteiro>(aula.PlanoJson, JsonIa.Opcoes)!;
        var anterior = aula.OrdemGlobal > 0 ? titulos[aula.OrdemGlobal - 1] : null;
        var proxima = aula.OrdemGlobal + 1 < titulos.Count ? titulos[aula.OrdemGlobal + 1] : null;

        // Schema só com os blocos desta aula (o schema com todos os blocos do gênero pode passar do limite da API).
        var blocos = PromptAula.BlocosDaAula(plano, genero.BlocosPermitidos);
        RespostaIa resposta;
        try
        {
            resposta = await Gerar(aula, genero, plano, anterior, proxima, blocos, ct);
        }
        catch (ErroIaException ex) when (ex.SchemaGrandeDemais)
        {
            blocos = PromptAula.BlocosMinimos.Where(genero.BlocosPermitidos.Contains).ToList();
            resposta = await Gerar(aula, genero, plano, anterior, proxima, blocos, ct);
        }
        await orcamento.Registrar(aula.CursoId, Etapas.Aula, resposta, ct);

        // Revisor: um segundo papel confere fatos, respostas da prática e coerência com a ficha, e devolve a aula final.
        var final = resposta.Json;
        try
        {
            var contexto = new PromptAula.ContextoAula(aula.CursoId, aula.Id, aula.Titulo, aula.RoteiroJson, plano, aula.ModuloTitulo, anterior, proxima);
            var revisada = await ia.GerarJson(PromptAula.ChamadaRevisao(
                genero, contexto, blocos, resposta.Json, opcoes.Value.Com(ConfigIaCurso.Ler(aula.ConfigIa))), ct);
            await orcamento.Registrar(aula.CursoId, Etapas.Revisao, revisada, ct);
            final = revisada.Json;
        }
        catch (ErroIaException ex)
        {
            // A revisão melhora a aula, mas não pode impedir que ela exista: segue com a versão do redator.
            logger.LogWarning(ex, "Revisão da aula {Aula} falhou; mantida a versão do redator", aula.Id);
        }

        var conteudo = FiltrarBlocos(final, blocos.ToHashSet());
        await Salvar(aula, conteudo, ct);
    }

    private Task<RespostaIa> Gerar(
        AulaParaGerar aula, GeneroDb genero, AulaRoteiro plano, string? anterior, string? proxima,
        IReadOnlyList<string> blocos, CancellationToken ct) =>
        ia.GerarJson(PromptAula.Chamada(genero,
            new PromptAula.ContextoAula(aula.CursoId, aula.Id, aula.Titulo, aula.RoteiroJson, plano, aula.ModuloTitulo, anterior, proxima),
            blocos, opcoes.Value.Com(ConfigIaCurso.Ler(aula.ConfigIa))), ct);

    /// <summary>
    /// Conteúdo salvo: abertura (texto) → blocos do corpo → prática (exercícios) → resumo com gancho.
    /// Descarta blocos de tipo não permitido (defesa extra além do schema).
    /// </summary>
    public static string FiltrarBlocos(JsonElement json, HashSet<string> permitidos)
    {
        var blocos = new JsonArray();
        if (json.TryGetProperty("abertura", out var abertura) && abertura.TryGetProperty("markdown", out var md))
            blocos.Add(new JsonObject { ["tipo"] = "texto", ["markdown"] = md.GetString() });
        foreach (var bloco in json.GetProperty("blocos").EnumerateArray())
        {
            if (bloco.TryGetProperty("tipo", out var tipo) && permitidos.Contains(tipo.GetString() ?? ""))
                blocos.Add(JsonNode.Parse(bloco.GetRawText()));
        }
        if (json.TryGetProperty("pratica", out var pratica) && pratica.ValueKind == JsonValueKind.Array)
            foreach (var questao in pratica.EnumerateArray())
            {
                var exercicio = JsonNode.Parse(questao.GetRawText())!.AsObject();
                exercicio.Insert(0, "tipo", "exercicio");
                blocos.Add(exercicio);
            }
        if (json.TryGetProperty("resumo", out var resumo))
        {
            var final = JsonNode.Parse(resumo.GetRawText())!.AsObject();
            final.Insert(0, "tipo", "resumo");
            blocos.Add(final);
        }

        if (blocos.Count == 0) throw new ErroIaException("A IA não devolveu nenhum bloco válido.");
        return new JsonObject { ["blocos"] = blocos }.ToJsonString();
    }

    private async Task Salvar(AulaParaGerar aula, string conteudo, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        // Blocos "imagem" ganham um arquivo pendente e a geração entra na fila; a aula não espera pelas imagens.
        conteudo = await ImagensDaAula.Preparar(conexao, transacao, aula.CursoId, conteudo);

        await conexao.ExecuteAsync("""
            UPDATE courseai.aula SET status = 'pronta', conteudo_json = @Conteudo::jsonb, gerada_em = now(), erro = NULL
            WHERE id = @Id
            """, new { aula.Id, Conteudo = conteudo }, transacao);

        // Trava a linha do curso ANTES de contar: com vários workers em paralelo, cada transação só enxerga as
        // aulas já confirmadas pelas outras depois de obter a trava (num comando separado, com snapshot novo).
        await conexao.ExecuteAsync("SELECT 1 FROM courseai.curso WHERE id = @CursoId FOR UPDATE", new { aula.CursoId }, transacao);

        // Recalcula o contador e marca o curso como completo quando todas as aulas estiverem prontas.
        await conexao.ExecuteAsync("""
            UPDATE courseai.curso c SET
                aulas_geradas = x.prontas,
                status = CASE WHEN x.prontas = c.total_aulas AND c.status IN ('pronto', 'completando') THEN 'completo' ELSE c.status END,
                atualizado_em = now()
            FROM (SELECT count(*)::int AS prontas FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
                  WHERE m.curso_id = @CursoId AND a.status = 'pronta') x
            WHERE c.id = @CursoId
            """, new { aula.CursoId }, transacao);

        await transacao.CommitAsync(ct);
    }

    public async Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.aula SET status = 'falhou', erro = @Erro WHERE id = @AlvoId AND status <> 'pronta'",
            new { job.AlvoId, Erro = erro });
    }
}
