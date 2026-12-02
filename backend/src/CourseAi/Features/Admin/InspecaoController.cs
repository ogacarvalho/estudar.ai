using System.Text;
using System.Text.Json;
using CourseAi.Features.Contas;
using CourseAi.Features.Cursos;
using CourseAi.Fila.Handlers;
using CourseAi.Geracao;
using CourseAi.Geracao.Aula;
using CourseAi.Geracao.Blocos;
using CourseAi.Geracao.Diagnostico;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Roteiro;
using CourseAi.Infra.Armazenamento;
using CourseAi.Infra.Imagem;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Features.Admin;

/// <summary>
/// Ferramenta "Inspecionar" (só admin): tudo sobre um curso para depuração — configuração, gênero, triagem,
/// roteiro, aulas com diagnóstico, cada chamada de IA (pedido e resposta), imagens, custos e fila.
/// </summary>
[ApiController]
[Route("api/admin")]
[Authorize(Policy = Politicas.Admin)]
public sealed class InspecaoController(
    NpgsqlDataSource dataSource, RepositorioGeneros generos, RepositorioCursos cursos, RegistroAcessoAdmin acessos,
    IClienteIa ia, IOptions<OpcoesIa> opcoesIa, IOptions<OpcoesImagem> opcoesImagem) : ControllerBase
{
    private sealed class LinhaCurso
    {
        public string Info { get; set; } = "";
        public string? Roteiro { get; set; }
        public Guid GeneroId { get; set; }
        public string PedidoOriginal { get; set; } = "";
        public string TituloCanonico { get; set; } = "";
        public string[] PalavrasChave { get; set; } = [];
    }

    private sealed class LinhaAula
    {
        public Guid Id { get; set; }
        public Guid ModuloId { get; set; }
        public int ModuloOrdem { get; set; }
        public string ModuloTitulo { get; set; } = "";
        public string ModuloObjetivo { get; set; } = "";
        public int Ordem { get; set; }
        public string Titulo { get; set; } = "";
        public string Status { get; set; } = "";
        public string? Erro { get; set; }
        public int VersaoConteudo { get; set; }
        public DateTime? GeradaEm { get; set; }
        public int MinutosEstimados { get; set; }
        public string PlanoJson { get; set; } = "";
        public string? ConteudoJson { get; set; }
        public Guid? AudioArquivoId { get; set; }
        public int? BlocosNaResposta { get; set; }
        public int Chamadas { get; set; }
    }

    private sealed class LinhaArquivo
    {
        public Guid Id { get; set; }
        public string Tipo { get; set; } = "";
        public string Status { get; set; } = "";
        public string? Prompt { get; set; }
        public string? Provedor { get; set; }
        public decimal CustoUsd { get; set; }
        public string? Erro { get; set; }
        public string Mime { get; set; } = "";
        public long? TamanhoBytes { get; set; }
        public DateTime CriadoEm { get; set; }
    }

    [HttpGet("cursos/{id:guid}/inspecao")]
    public async Task<IActionResult> Inspecionar(Guid id, CancellationToken ct)
    {
        await RegistrarAcesso(id, RegistroAcessoAdmin.Acoes.Inspecionar, ct);
        var inspecao = await Montar(id, ct);
        return inspecao is null ? NotFound() : Ok(inspecao);
    }

    /// <summary>Uma chamada de IA completa: system, mensagem, schema, resposta bruta e métricas.</summary>
    [HttpGet("chamadas-ia/{id:guid}")]
    public async Task<IActionResult> Chamada(Guid id, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var json = await conexao.ExecuteScalarAsync<string?>(
            $"SELECT {SqlChamadaCompleta} FROM courseai.chamada_ia ch WHERE ch.id = @Id", new { Id = id });
        return json is null ? NotFound() : Content(json, "application/json");
    }

    /// <summary>O pedido de roteiro que seria enviado AGORA (prompts e configuração atuais).</summary>
    [HttpGet("cursos/{id:guid}/pedido-roteiro")]
    public async Task<IActionResult> PedidoRoteiro(Guid id, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var curso = await conexao.QuerySingleOrDefaultAsync<LinhaCurso>("""
            SELECT '' AS info, genero_id, pedido_original, titulo_canonico, palavras_chave FROM courseai.curso WHERE id = @Id
            """, new { Id = id });
        if (curso is null) return NotFound();

        var genero = await generos.Obter(curso.GeneroId, ct);
        return Ok(Pedido(PromptRoteiro.Chamada(genero, curso.PedidoOriginal, curso.TituloCanonico, curso.PalavrasChave, opcoesIa.Value, id)));
    }

    /// <summary>O pedido desta aula que seria enviado AGORA (prompts, roteiro salvo e configuração atuais).</summary>
    [HttpGet("aulas/{id:guid}/pedido")]
    public async Task<IActionResult> PedidoAula(Guid id, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var curso = await conexao.QuerySingleOrDefaultAsync<(Guid CursoId, Guid GeneroId, string? Roteiro)>("""
            SELECT c.id, c.genero_id, c.roteiro_json::text
            FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id JOIN courseai.curso c ON c.id = m.curso_id
            WHERE a.id = @Id
            """, new { Id = id });
        if (curso.CursoId == Guid.Empty || curso.Roteiro is null) return NotFound();

        var aulas = (await conexao.QueryAsync<(Guid Id, string Titulo, string Plano, string Modulo)>("""
            SELECT a.id, a.titulo, a.plano_json::text, m.titulo
            FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
            WHERE m.curso_id = @CursoId ORDER BY m.ordem, a.ordem
            """, new { curso.CursoId })).ToList();
        var i = aulas.FindIndex(a => a.Id == id);
        var aula = aulas[i];

        var genero = await generos.Obter(curso.GeneroId, ct);
        var plano = JsonSerializer.Deserialize<AulaRoteiro>(aula.Plano, JsonIa.Opcoes)!;
        var contexto = new PromptAula.ContextoAula(curso.CursoId, id, aula.Titulo, curso.Roteiro, plano, aula.Modulo,
            i > 0 ? aulas[i - 1].Titulo : null, i + 1 < aulas.Count ? aulas[i + 1].Titulo : null);
        var blocos = PromptAula.BlocosDaAula(plano, genero.BlocosPermitidos);
        return Ok(Pedido(PromptAula.Chamada(genero, contexto, blocos, opcoesIa.Value)));
    }

    /// <summary>Tudo num arquivo JSON: a inspeção + todas as chamadas de IA completas.</summary>
    [HttpGet("cursos/{id:guid}/exportar")]
    public async Task<IActionResult> Exportar(Guid id, CancellationToken ct)
    {
        await RegistrarAcesso(id, RegistroAcessoAdmin.Acoes.Exportar, ct);
        var inspecao = await Montar(id, ct);
        if (inspecao is null) return NotFound();

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var chamadas = await conexao.ExecuteScalarAsync<string>($"""
            SELECT coalesce(jsonb_agg({SqlChamadaCompleta} ORDER BY ch.criado_em), '[]')::text
            FROM courseai.chamada_ia ch WHERE ch.curso_id = @Id
            """, new { Id = id });

        var json = JsonSerializer.Serialize(new { inspecao, chamadasCompletas = JsonDocument.Parse(chamadas!).RootElement },
            new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true });
        return File(Encoding.UTF8.GetBytes(json), "application/json", $"curso-{id}.json");
    }

    /// <summary>Inspecionar o curso de outra pessoa fica registrado (privacidade e auditoria).</summary>
    private async Task RegistrarAcesso(Guid cursoId, string acao, CancellationToken ct)
    {
        var dados = await cursos.ObterContexto(cursoId, User.IdUsuario(), ehAdmin: true, ct);
        if (dados is { } d && RegistroAcessoAdmin.Precisa(d.Contexto)) await acessos.Registrar(User.IdUsuario(), cursoId, acao, ct);
    }

    private static object Pedido(ChamadaIa c) => new
    {
        c.Etapa, c.Modelo, c.Esforco, c.MaxTokens, c.System, c.Mensagem, c.Schema,
        Observacao = "Pedido montado agora com os prompts e a configuração atuais (pode diferir do que foi enviado na época).",
    };

    private const string SqlChamadaCompleta = """
        jsonb_build_object(
            'id', ch.id, 'cursoId', ch.curso_id, 'aulaId', ch.aula_id, 'etapa', ch.etapa, 'provedor', ch.provedor,
            'modelo', ch.modelo, 'esforco', ch.esforco, 'maxTokens', ch.max_tokens, 'system', ch.system,
            'mensagem', ch.mensagem, 'schema', ch.schema, 'resposta', ch.resposta, 'sucesso', ch.sucesso, 'erro', ch.erro,
            'tokensEntrada', ch.tokens_entrada, 'tokensSaida', ch.tokens_saida, 'tokensCacheLeitura', ch.tokens_cache_leitura,
            'tokensCacheEscrita', ch.tokens_cache_escrita, 'custoUsd', ch.custo_usd, 'duracaoMs', ch.duracao_ms,
            'criadoEm', ch.criado_em)
        """;

    private async Task<object?> Montar(Guid id, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);

        var curso = await conexao.QuerySingleOrDefaultAsync<LinhaCurso>("""
            SELECT jsonb_build_object(
                'id', c.id, 'titulo', c.titulo, 'descricao', c.descricao, 'status', c.status, 'origem', c.origem,
                'visibilidade', c.visibilidade, 'versaoRoteiro', c.versao_roteiro, 'totalAulas', c.total_aulas,
                'aulasGeradas', c.aulas_geradas, 'minutosEstimados', c.minutos_estimados, 'custoUsd', c.custo_usd,
                'orcamentoUsd', c.orcamento_usd, 'capaArquivoId', c.capa_arquivo_id, 'publicadoEm', c.publicado_em,
                'criadoEm', c.criado_em, 'atualizadoEm', c.atualizado_em,
                'configIa', c.config_ia, 'experimento', c.experimento,
                'inscritos', (SELECT count(*) FROM courseai.inscricao i WHERE i.curso_id = c.id AND i.cancelada_em IS NULL),
                'dono', jsonb_build_object('id', u.id, 'email', u.email, 'nome', u.nome_exibicao, 'plano', u.plano, 'papel', u.papel),
                'genero', jsonb_build_object(
                    'id', g.id, 'slug', g.slug, 'nome', g.nome, 'descricao', g.descricao, 'versao', g.versao, 'ativo', g.ativo,
                    'blocosPermitidos', to_jsonb(g.blocos_permitidos), 'estiloImagem', g.estilo_imagem,
                    'orientacoesRoteiro', g.orientacoes_roteiro, 'orientacoesRedator', g.orientacoes_redator, 'evitar', g.evitar)
            )::text AS info,
            c.roteiro_json::text AS roteiro, c.genero_id, c.pedido_original, c.titulo_canonico, c.palavras_chave
            FROM courseai.curso c
            JOIN courseai.usuario u ON u.id = c.dono_id
            JOIN courseai.genero g ON g.id = c.genero_id
            WHERE c.id = @Id
            """, new { Id = id });
        if (curso is null) return null;

        var genero = await generos.Obter(curso.GeneroId, ct);

        // Roteiro salvo × roteiro como a IA devolveu (antes dos limites e do filtro de blocos).
        RoteiroCurso? roteiro = curso.Roteiro is null ? null : JsonSerializer.Deserialize<RoteiroCurso>(curso.Roteiro, JsonIa.Opcoes);
        var brutoTexto = await conexao.ExecuteScalarAsync<string?>("""
            SELECT resposta::text FROM courseai.chamada_ia
            WHERE curso_id = @Id AND etapa = 'roteiro' AND sucesso ORDER BY criado_em DESC LIMIT 1
            """, new { Id = id });
        RoteiroCurso? bruto = null;
        try { if (brutoTexto is not null) bruto = JsonSerializer.Deserialize<RoteiroCurso>(brutoTexto, JsonIa.Opcoes); }
        catch (JsonException) { /* resposta fora do formato: o diagnóstico usa só o salvo */ }

        var linhasAulas = (await conexao.QueryAsync<LinhaAula>("""
            SELECT a.id, m.id AS modulo_id, m.ordem AS modulo_ordem, m.titulo AS modulo_titulo, m.objetivo AS modulo_objetivo,
                   a.ordem, a.titulo, a.status, a.erro, a.versao_conteudo, a.gerada_em, a.minutos_estimados,
                   a.plano_json::text AS plano_json, a.conteudo_json::text AS conteudo_json, a.audio_arquivo_id,
                   (SELECT jsonb_array_length(ch.resposta -> 'blocos') FROM courseai.chamada_ia ch
                    WHERE ch.aula_id = a.id AND ch.sucesso ORDER BY ch.criado_em DESC LIMIT 1) AS blocos_na_resposta,
                   (SELECT count(*) FROM courseai.chamada_ia ch WHERE ch.aula_id = a.id)::int AS chamadas
            FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
            WHERE m.curso_id = @Id
            ORDER BY m.ordem, a.ordem
            """, new { Id = id })).ToList();

        var modulos = linhasAulas.GroupBy(a => (a.ModuloId, a.ModuloOrdem, a.ModuloTitulo, a.ModuloObjetivo)).Select(g => new
        {
            Id = g.Key.ModuloId, Ordem = g.Key.ModuloOrdem, Titulo = g.Key.ModuloTitulo, Objetivo = g.Key.ModuloObjetivo,
            Aulas = g.Select(MontarAula).ToList(),
        }).ToList();

        var arquivos = (await conexao.QueryAsync<LinhaArquivo>("""
            SELECT id, tipo, status, prompt, provedor, custo_usd, erro, mime, tamanho_bytes, criado_em
            FROM courseai.arquivo WHERE curso_id = @Id ORDER BY criado_em
            """, new { Id = id })).Select(a => new
        {
            a.Id, a.Tipo, a.Status, a.Prompt, a.Provedor, a.CustoUsd, a.Erro, a.Mime, a.TamanhoBytes, a.CriadoEm,
            PromptFinal = a.Prompt is not null && a.Tipo is TiposArquivo.Capa or TiposArquivo.ImagemAula
                ? PromptImagem.Final(a.Prompt!, genero.EstiloImagem) : null,
            Url = a.Status == "pronto" ? RepositorioArquivos.UrlPublica(a.Id) : null,
        }).ToList();

        // Jobs do curso, das aulas, dos arquivos e das inscrições.
        var alvos = new List<Guid> { id };
        alvos.AddRange(linhasAulas.Select(a => a.Id));
        alvos.AddRange(arquivos.Select(a => a.Id));
        alvos.AddRange(await conexao.QueryAsync<Guid>("SELECT id FROM courseai.inscricao WHERE curso_id = @Id", new { Id = id }));

        var jobs = await conexao.ExecuteScalarAsync<string>("""
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'id', id, 'tipo', tipo, 'alvoId', alvo_id, 'status', status, 'prioridade', prioridade,
                'tentativas', tentativas, 'maxTentativas', max_tentativas, 'erro', erro, 'chave', chave_idempotencia,
                'criadoEm', criado_em, 'iniciadoEm', iniciado_em, 'finalizadoEm', finalizado_em) ORDER BY criado_em), '[]')::text
            FROM courseai.job WHERE alvo_id = ANY(@Alvos)
            """, new { Alvos = alvos.ToArray() });

        var chamadas = await conexao.ExecuteScalarAsync<string>("""
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'id', id, 'etapa', etapa, 'aulaId', aula_id, 'provedor', provedor, 'modelo', modelo, 'esforco', esforco,
                'maxTokens', max_tokens, 'sucesso', sucesso, 'erro', erro, 'tokensEntrada', tokens_entrada,
                'tokensSaida', tokens_saida, 'tokensCacheLeitura', tokens_cache_leitura, 'tokensCacheEscrita', tokens_cache_escrita,
                'custoUsd', custo_usd, 'duracaoMs', duracao_ms, 'criadoEm', criado_em) ORDER BY criado_em), '[]')::text
            FROM courseai.chamada_ia WHERE curso_id = @Id
            """, new { Id = id });

        var custos = await conexao.ExecuteScalarAsync<string>("""
            SELECT coalesce(jsonb_agg(x ORDER BY x.etapa, x.modelo), '[]')::text FROM (
                SELECT etapa, modelo, count(*) AS chamadas, sum(custo_usd) AS "custoUsd",
                       sum(tokens_entrada) AS "tokensEntrada", sum(tokens_saida) AS "tokensSaida",
                       sum(tokens_cache_leitura) AS "tokensCacheLeitura", round(avg(duracao_ms)) AS "duracaoMediaMs"
                FROM courseai.uso_ia WHERE curso_id = @Id GROUP BY etapa, modelo) x
            """, new { Id = id });

        var acessosAdmin = await conexao.ExecuteScalarAsync<string>("""
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'email', u.email, 'nome', u.nome_exibicao, 'acao', a.acao, 'criadoEm', a.criado_em) ORDER BY a.criado_em DESC), '[]')::text
            FROM (SELECT * FROM courseai.acesso_admin WHERE curso_id = @Id ORDER BY criado_em DESC LIMIT 50) a
            JOIN courseai.usuario u ON u.id = a.usuario_id
            """, new { Id = id });

        return new
        {
            Curso = Json(curso.Info),
            AcessosAdmin = Json(acessosAdmin!),
            Triagem = new { curso.PedidoOriginal, curso.TituloCanonico, curso.PalavrasChave },
            Configuracao = new
            {
                ProvedorIa = ia.Nome,
                opcoesIa.Value.Modelos, opcoesIa.Value.Esforcos, opcoesIa.Value.MaxTokensRoteiro,
                opcoesIa.Value.OrcamentoPorCurso, opcoesIa.Value.LimiarSimilaridade, opcoesIa.Value.EstimativaPorEtapa,
                Imagem = new { opcoesImagem.Value.Provedor, opcoesImagem.Value.Modelo, opcoesImagem.Value.Qualidade },
            },
            Roteiro = roteiro is null ? null : new
            {
                Json = Json(curso.Roteiro!),
                Diagnostico = DiagnosticoGeracao.Roteiro(roteiro, bruto, genero.BlocosPermitidos),
                TemRespostaBruta = bruto is not null,
            },
            Modulos = modulos,
            Chamadas = Json(chamadas!),
            Custos = Json(custos!),
            Arquivos = arquivos,
            Jobs = Json(jobs!),
        };
    }

    private static object MontarAula(LinhaAula a)
    {
        var plano = JsonSerializer.Deserialize<AulaRoteiro>(a.PlanoJson, JsonIa.Opcoes)!;
        JsonElement? conteudo = a.ConteudoJson is null ? null : Json(a.ConteudoJson);
        return new
        {
            a.Id, a.Ordem, a.Titulo, a.Status, a.Erro, a.VersaoConteudo, a.GeradaEm, a.MinutosEstimados, a.AudioArquivoId,
            a.Chamadas,
            Plano = Json(a.PlanoJson),
            Conteudo = conteudo,
            Narracao = conteudo is { } c1 ? Narracao.Trechos(a.Titulo, c1) : null,
            Diagnostico = conteudo is { } c2 ? DiagnosticoGeracao.Aula(plano, c2, a.BlocosNaResposta) : null,
        };
    }

    private static JsonElement Json(string texto) => JsonDocument.Parse(texto).RootElement.Clone();
}
