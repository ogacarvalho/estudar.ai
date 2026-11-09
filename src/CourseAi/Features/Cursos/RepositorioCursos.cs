using System.Text.Json;
using CourseAi.Fila;
using CourseAi.Geracao.Generos;
using CourseAi.Infra.Armazenamento;
using Dapper;
using Npgsql;

namespace CourseAi.Features.Cursos;

/// <summary>Curso nas listas (biblioteca, aba Cursos), já com as ações permitidas ao usuário.</summary>
public sealed record CursoResumo(
    Guid Id, string Titulo, string Descricao, string Status, string Origem, string Visibilidade, string Genero,
    int TotalAulas, int AulasGeradas, int MinutosEstimados, int? Percentual, bool Inscrito, bool Concluido, string? CapaUrl,
    Guid? UltimaAulaId, IReadOnlyList<string> Acoes, bool EhDono);

public sealed record AulaItem(Guid Id, int Ordem, string Titulo, string Status, int MinutosEstimados, bool Concluida);
public sealed record ModuloItem(Guid Id, int Ordem, string Titulo, string Objetivo, bool Liberado, IReadOnlyList<AulaItem> Aulas);
/// <summary>Datas vindas do Postgres (timestamptz) chegam como DateTime em UTC.</summary>
public sealed record InscricaoInfo(int Percentual, Guid? UltimaAulaId, DateTime? ConcluidaEm);

public sealed record CursoDetalhe(
    Guid Id, string Titulo, string Descricao, string Status, string Origem, string Visibilidade, string Genero,
    int TotalAulas, int AulasGeradas, int MinutosEstimados, bool EhDono, string? CapaUrl, bool CapaPendente,
    string? PublicoAlvo, IReadOnlyList<string> Objetivos, IReadOnlyList<string> PreRequisitos,
    InscricaoInfo? Inscricao, IReadOnlyList<ModuloItem> Modulos, IReadOnlyList<string> Acoes, bool SomenteLeitura,
    string? Aviso, ArquivoPraticaInfo? ArquivoPratica, string? Voz);

/// <summary>O arquivo de dados do curso, para baixar (só existe em cursos que praticam numa planilha).</summary>
public sealed record ArquivoPraticaInfo(string Url, string Nome, string? Descricao);

public sealed class RepositorioCursos(NpgsqlDataSource dataSource)
{
    private sealed record LinhaContexto(
        Guid DonoId, string Status, string Visibilidade, string Origem, int VersaoRoteiro, Guid? InscricaoId, bool TemOutrosInscritos,
        bool VozLivre);

    /// <summary>Contexto de permissão de (usuário, curso). Null se o curso não existe.</summary>
    public async Task<(ContextoCurso Contexto, int VersaoRoteiro, Guid? InscricaoId)?> ObterContexto(
        Guid cursoId, Guid usuarioId, bool ehAdmin, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var linha = await conexao.QuerySingleOrDefaultAsync<LinhaContexto>("""
            SELECT c.dono_id, c.status, c.visibilidade, c.origem, c.versao_roteiro,
                   (SELECT i.id FROM courseai.inscricao i
                    WHERE i.curso_id = c.id AND i.usuario_id = @UsuarioId AND i.cancelada_em IS NULL) AS inscricao_id,
                   EXISTS (SELECT 1 FROM courseai.inscricao i
                           WHERE i.curso_id = c.id AND i.usuario_id <> @UsuarioId AND i.cancelada_em IS NULL) AS tem_outros_inscritos,
                   NOT EXISTS (SELECT 1 FROM courseai.modulo m JOIN courseai.aula a ON a.modulo_id = m.id
                               WHERE m.curso_id = c.id AND a.audio_arquivo_id IS NOT NULL)
                   AND NOT EXISTS (SELECT 1 FROM courseai.inscricao i JOIN courseai.progresso_aula p ON p.inscricao_id = i.id
                                   WHERE i.curso_id = c.id) AS voz_livre
            FROM courseai.curso c WHERE c.id = @CursoId
            """, new { CursoId = cursoId, UsuarioId = usuarioId });
        if (linha is null) return null;

        var contexto = new ContextoCurso(
            EhDono: linha.DonoId == usuarioId, EhAdmin: ehAdmin, Inscrito: linha.InscricaoId is not null,
            TemOutrosInscritos: linha.TemOutrosInscritos, Status: linha.Status, Visibilidade: linha.Visibilidade,
            DaPlataforma: linha.Origem == "plataforma", VozLivre: linha.VozLivre);
        return (contexto, linha.VersaoRoteiro, linha.InscricaoId);
    }

    /// <summary>Guarda a voz da narração do curso (a ação só é oferecida antes do primeiro áudio e da primeira aula concluída).</summary>
    public async Task EscolherVoz(Guid cursoId, string voz, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("UPDATE courseai.curso SET voz = @Voz, atualizado_em = now() WHERE id = @CursoId",
            new { CursoId = cursoId, Voz = voz });
    }

    public async Task<int> CursosCriadosNoMes(Guid usuarioId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.ExecuteScalarAsync<int>("""
            SELECT count(*) FROM courseai.curso
            WHERE dono_id = @UsuarioId AND origem = 'usuario' AND criado_em >= date_trunc('month', now())
            """, new { UsuarioId = usuarioId });
    }

    /// <summary>Cria o curso (aguardando roteiro), inscreve o dono e enfileira o roteiro, tudo numa transação.</summary>
    public async Task<Guid> Criar(
        Guid donoId, bool ehAdmin, string pedido, GeneroDb genero, string tituloCanonico,
        IReadOnlyList<string> palavrasChave, decimal orcamento, CancellationToken ct)
    {
        var cursoId = Guid.CreateVersion7();
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        await conexao.ExecuteAsync("""
            INSERT INTO courseai.curso
                (id, dono_id, origem, genero_id, pedido_original, titulo, titulo_canonico, palavras_chave, orcamento_usd)
            VALUES
                (@Id, @DonoId, @Origem, @GeneroId, @Pedido, @Titulo, @Titulo, @Palavras, @Orcamento)
            """,
            new
            {
                Id = cursoId, DonoId = donoId, Origem = ehAdmin ? "plataforma" : "usuario", GeneroId = genero.Id,
                Pedido = pedido, Titulo = tituloCanonico, Palavras = palavrasChave.ToArray(), Orcamento = orcamento,
            }, transacao);

        await conexao.ExecuteAsync(
            "INSERT INTO courseai.inscricao (id, usuario_id, curso_id) VALUES (@Id, @UsuarioId, @CursoId)",
            new { Id = Guid.CreateVersion7(), UsuarioId = donoId, CursoId = cursoId }, transacao);

        await FilaJobs.Enfileirar(conexao, TiposJob.GerarRoteiro, cursoId, FilaJobs.ChaveRoteiro(cursoId, 1),
            Prioridades.Usuario, transacao: transacao);

        await transacao.CommitAsync(ct);
        return cursoId;
    }

    public async Task Inscrever(Guid cursoId, Guid usuarioId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("""
            INSERT INTO courseai.inscricao (id, usuario_id, curso_id) VALUES (@Id, @UsuarioId, @CursoId)
            ON CONFLICT (usuario_id, curso_id) DO UPDATE SET cancelada_em = NULL
            """, new { Id = Guid.CreateVersion7(), UsuarioId = usuarioId, CursoId = cursoId });
    }

    public async Task Desinscrever(Guid cursoId, Guid usuarioId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.inscricao SET cancelada_em = now() WHERE curso_id = @CursoId AND usuario_id = @UsuarioId",
            new { CursoId = cursoId, UsuarioId = usuarioId });
    }

    /// <summary>Publicar = completar: o curso fica público, mas só aparece na comunidade quando estiver completo.</summary>
    public async Task Publicar(Guid cursoId, int versaoRoteiro, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);
        await conexao.ExecuteAsync("""
            UPDATE courseai.curso SET visibilidade = 'publico', publicado_em = now(),
                   status = CASE WHEN status = 'completo' THEN status ELSE 'completando' END, atualizado_em = now()
            WHERE id = @CursoId
            """, new { CursoId = cursoId }, transacao);
        await FilaJobs.Enfileirar(conexao, TiposJob.CompletarCurso, cursoId, FilaJobs.ChaveCompletar(cursoId, versaoRoteiro),
            Prioridades.Lote, transacao: transacao);
        await transacao.CommitAsync(ct);
    }

    public async Task Completar(Guid cursoId, int versaoRoteiro, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.curso SET status = 'completando', atualizado_em = now() WHERE id = @CursoId AND status = 'pronto'",
            new { CursoId = cursoId }, transacao);
        await FilaJobs.Enfileirar(conexao, TiposJob.CompletarCurso, cursoId, FilaJobs.ChaveCompletar(cursoId, versaoRoteiro),
            Prioridades.Lote, transacao: transacao);
        await transacao.CommitAsync(ct);
    }

    public async Task Despublicar(Guid cursoId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.curso SET visibilidade = 'privado', publicado_em = NULL, atualizado_em = now() WHERE id = @CursoId",
            new { CursoId = cursoId });
    }

    /// <summary>
    /// Re-gerar roteiro (admin): nova versão da estrutura. O progresso do admin é zerado, os derivados antigos
    /// deixam de valer e o orçamento é renovado (re-gerações não contam no orçamento do dono).
    /// </summary>
    public async Task RegerarRoteiro(Guid cursoId, decimal orcamentoNovo, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        var versao = await conexao.ExecuteScalarAsync<int>("""
            UPDATE courseai.curso SET status = 'gerando_roteiro', versao_roteiro = versao_roteiro + 1,
                   orcamento_usd = custo_usd + @Orcamento, total_aulas = 0, aulas_geradas = 0, atualizado_em = now()
            WHERE id = @CursoId RETURNING versao_roteiro
            """, new { CursoId = cursoId, Orcamento = orcamentoNovo }, transacao);

        await conexao.ExecuteAsync("""
            UPDATE courseai.inscricao SET percentual = 0, ultima_aula_id = NULL, concluida_em = NULL WHERE curso_id = @CursoId
            """, new { CursoId = cursoId }, transacao);
        await DescartarDerivados(conexao, transacao, cursoId);

        await FilaJobs.Enfileirar(conexao, TiposJob.GerarRoteiro, cursoId, FilaJobs.ChaveRoteiro(cursoId, versao),
            Prioridades.Usuario, transacao: transacao);
        await transacao.CommitAsync(ct);
    }

    /// <summary>Re-gerar conteúdo (admin): mantém módulos, aulas e progresso; todas as aulas são reescritas sob demanda.</summary>
    public async Task RegerarConteudo(Guid cursoId, decimal orcamentoNovo, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        await conexao.ExecuteAsync("""
            UPDATE courseai.aula a SET status = 'pendente', conteudo_json = NULL, audio_arquivo_id = NULL, audio_marcas = NULL, erro = NULL,
                   gerada_em = NULL, versao_conteudo = versao_conteudo + 1
            FROM courseai.modulo m WHERE m.id = a.modulo_id AND m.curso_id = @CursoId
            """, new { CursoId = cursoId }, transacao);
        await conexao.ExecuteAsync("""
            UPDATE courseai.curso SET status = 'pronto', aulas_geradas = 0, orcamento_usd = custo_usd + @Orcamento, atualizado_em = now()
            WHERE id = @CursoId
            """, new { CursoId = cursoId, Orcamento = orcamentoNovo }, transacao);
        await DescartarDerivados(conexao, transacao, cursoId);

        // A primeira aula volta a ser pré-carregada.
        var primeira = await conexao.QuerySingleOrDefaultAsync<(Guid Id, int Versao)?>("""
            SELECT a.id, a.versao_conteudo FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
            WHERE m.curso_id = @CursoId ORDER BY m.ordem, a.ordem LIMIT 1
            """, new { CursoId = cursoId }, transacao);
        if (primeira is { } p)
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarAula, p.Id, FilaJobs.ChaveAula(p.Id, p.Versao), Prioridades.PreCarga, transacao: transacao);

        await transacao.CommitAsync(ct);
    }

    /// <summary>
    /// PDF e audiolivro antigos não valem para o conteúdo novo: são desvinculados do curso.
    /// O arquivo físico fica órfão no armazenamento (limpeza de órfãos ainda não implementada).
    /// </summary>
    private static Task DescartarDerivados(NpgsqlConnection conexao, NpgsqlTransaction transacao, Guid cursoId) =>
        conexao.ExecuteAsync(
            "UPDATE courseai.arquivo SET curso_id = NULL WHERE curso_id = @CursoId AND tipo IN ('pdf', 'audiolivro')",
            new { CursoId = cursoId }, transacao);

    public sealed record EstadoDerivado(string Status, string? Url);

    /// <summary>Estado atual de PDF e audiolivro do curso (nenhum, pendente, processando, pronto, falhou).</summary>
    public async Task<Dictionary<string, EstadoDerivado>> ObterDerivados(Guid cursoId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var linhas = await conexao.QueryAsync<(string Tipo, Guid Id, string Status)>("""
            SELECT DISTINCT ON (tipo) tipo, id, status FROM courseai.arquivo
            WHERE curso_id = @CursoId AND tipo IN ('pdf', 'audiolivro')
            ORDER BY tipo, criado_em DESC
            """, new { CursoId = cursoId });

        var estados = new Dictionary<string, EstadoDerivado>
        {
            ["pdf"] = new("nenhum", null),
            ["audiolivro"] = new("nenhum", null),
        };
        foreach (var l in linhas)
            estados[l.Tipo] = new(l.Status, l.Status == "pronto" ? $"/api/arquivos/{l.Id}" : null);
        return estados;
    }

    /// <summary>Pede um derivado (pdf | audiolivro). Se já existe um pendente/pronto, não duplica; se falhou, tenta de novo.</summary>
    public async Task SolicitarDerivado(Guid cursoId, string tipo, CancellationToken ct)
    {
        var jobTipo = tipo == "pdf" ? TiposJob.GerarPdf : TiposJob.GerarAudiolivro;
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        await conexao.ExecuteAsync("SELECT 1 FROM courseai.curso WHERE id = @CursoId FOR UPDATE", new { CursoId = cursoId }, transacao);
        var atual = await conexao.QuerySingleOrDefaultAsync<(Guid Id, string Status)?>("""
            SELECT id, status FROM courseai.arquivo WHERE curso_id = @CursoId AND tipo = @Tipo ORDER BY criado_em DESC LIMIT 1
            """, new { CursoId = cursoId, Tipo = tipo }, transacao);

        var arquivoId = atual is { Status: not "falhou" } a
            ? a.Id
            : await RepositorioArquivos.CriarPendente(conexao, tipo, cursoId, null, transacao);

        await FilaJobs.Enfileirar(conexao, jobTipo, arquivoId, FilaJobs.ChaveArquivo(jobTipo, arquivoId), Prioridades.Usuario, transacao: transacao);
        await transacao.CommitAsync(ct);
    }

    public async Task Arquivar(Guid cursoId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.curso SET status = 'arquivado', atualizado_em = now() WHERE id = @CursoId",
            new { CursoId = cursoId }, transacao);
        // Jobs ainda pendentes deste curso não precisam mais rodar.
        await conexao.ExecuteAsync("""
            UPDATE courseai.job SET status = 'cancelado', finalizado_em = now()
            WHERE status = 'pendente' AND (alvo_id = @CursoId OR alvo_id IN (
                SELECT a.id FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id WHERE m.curso_id = @CursoId))
            """, new { CursoId = cursoId }, transacao);
        await transacao.CommitAsync(ct);
    }

    private sealed record LinhaCurso(
        Guid Id, string Titulo, string Descricao, string Status, string Origem, string Visibilidade, string Genero,
        int TotalAulas, int AulasGeradas, int MinutosEstimados, string? RoteiroJson, string? CapaUrl, bool CapaPendente,
        Guid? ArquivoPraticaId, string? ArquivoPraticaNome, string? Voz);

    private sealed record LinhaAula(
        Guid ModuloId, int ModuloOrdem, string ModuloTitulo, string ModuloObjetivo,
        Guid Id, int Ordem, string Titulo, string Status, int MinutosEstimados, bool Concluida);

    public async Task<CursoDetalhe> ObterDetalhe(Guid cursoId, ContextoCurso contexto, Guid? inscricaoId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var curso = await conexao.QuerySingleAsync<LinhaCurso>("""
            SELECT c.id, c.titulo, c.descricao, c.status, c.origem, c.visibilidade, g.nome AS genero,
                   c.total_aulas, c.aulas_geradas, c.minutos_estimados, c.roteiro_json::text AS roteiro_json,
                   CASE WHEN ca.status = 'pronto' THEN '/api/arquivos/' || ca.id END AS capa_url,
                   coalesce(ca.status IN ('pendente', 'processando'), false) AS capa_pendente,
                   ap.id AS arquivo_pratica_id, ap.prompt AS arquivo_pratica_nome, c.voz
            FROM courseai.curso c
            JOIN courseai.genero g ON g.id = c.genero_id
            LEFT JOIN courseai.arquivo ca ON ca.id = c.capa_arquivo_id
            LEFT JOIN courseai.arquivo ap ON ap.id = c.arquivo_pratica_id AND ap.status = 'pronto'
            WHERE c.id = @CursoId
            """, new { CursoId = cursoId });

        var aulas = (await conexao.QueryAsync<LinhaAula>("""
            SELECT m.id AS modulo_id, m.ordem AS modulo_ordem, m.titulo AS modulo_titulo, m.objetivo AS modulo_objetivo,
                   a.id, a.ordem, a.titulo, a.status, a.minutos_estimados,
                   EXISTS (SELECT 1 FROM courseai.progresso_aula p WHERE p.inscricao_id = @InscricaoId AND p.aula_id = a.id) AS concluida
            FROM courseai.modulo m JOIN courseai.aula a ON a.modulo_id = m.id
            WHERE m.curso_id = @CursoId
            ORDER BY m.ordem, a.ordem
            """, new { CursoId = cursoId, InscricaoId = inscricaoId })).ToList();

        var inscricao = inscricaoId is null ? null : await conexao.QuerySingleAsync<InscricaoInfo>(
            "SELECT percentual, ultima_aula_id, concluida_em FROM courseai.inscricao WHERE id = @InscricaoId",
            new { InscricaoId = inscricaoId });

        var porModulo = aulas.GroupBy(a => a.ModuloId).ToList();
        var concluidas = aulas.Where(a => a.Concluida).Select(a => a.Id).ToHashSet();
        var liberados = RegrasProgresso.ModulosLiberados(
            porModulo.Select(g => (IReadOnlyList<Guid>)g.Select(a => a.Id).ToList()).ToList(), concluidas);

        var modulos = porModulo.Select((g, i) =>
        {
            var primeira = g.First();
            return new ModuloItem(primeira.ModuloId, primeira.ModuloOrdem, primeira.ModuloTitulo, primeira.ModuloObjetivo,
                liberados[i], g.Select(a => new AulaItem(a.Id, a.Ordem, a.Titulo, a.Status, a.MinutosEstimados, a.Concluida)).ToList());
        }).ToList();

        string? publicoAlvo = null, aviso = null, descricaoArquivo = null;
        List<string> objetivos = [], preRequisitos = [];
        if (curso.RoteiroJson is not null)
        {
            using var roteiro = JsonDocument.Parse(curso.RoteiroJson);
            publicoAlvo = roteiro.RootElement.GetProperty("publico_alvo").GetString();
            objetivos = roteiro.RootElement.GetProperty("objetivos").EnumerateArray().Select(e => e.GetString()!).ToList();
            preRequisitos = roteiro.RootElement.GetProperty("pre_requisitos").EnumerateArray().Select(e => e.GetString()!).ToList();
            // Aviso geral do curso (definido uma vez pelo roteiro); roteiros antigos não têm.
            if (roteiro.RootElement.TryGetProperty("aviso", out var a) && a.ValueKind == JsonValueKind.String) aviso = a.GetString();
            if (roteiro.RootElement.TryGetProperty("arquivo_pratica", out var ap) && ap.ValueKind == JsonValueKind.Object
                && ap.TryGetProperty("descricao", out var d) && d.ValueKind == JsonValueKind.String) descricaoArquivo = d.GetString();
        }

        return new CursoDetalhe(
            curso.Id, curso.Titulo, curso.Descricao, curso.Status, curso.Origem, curso.Visibilidade, curso.Genero,
            curso.TotalAulas, curso.AulasGeradas, curso.MinutosEstimados, contexto.EhDono, curso.CapaUrl, curso.CapaPendente,
            publicoAlvo, objetivos, preRequisitos, inscricao, modulos, PermissoesCurso.Calcular(contexto), contexto.SomenteLeitura, aviso,
            curso.ArquivoPraticaId is { } pratica
                ? new ArquivoPraticaInfo($"/api/arquivos/{pratica}", curso.ArquivoPraticaNome ?? "arquivo-de-pratica.xlsx", descricaoArquivo)
                : null,
            curso.Voz);
    }

    private sealed class LinhaResumo
    {
        public Guid Id { get; set; }
        public string Titulo { get; set; } = "";
        public string Descricao { get; set; } = "";
        public string Status { get; set; } = "";
        public string Origem { get; set; } = "";
        public string Visibilidade { get; set; } = "";
        public string Genero { get; set; } = "";
        public int TotalAulas { get; set; }
        public int AulasGeradas { get; set; }
        public int MinutosEstimados { get; set; }
        public int? Percentual { get; set; }
        public bool Inscrito { get; set; }
        public bool Concluido { get; set; }
        public string? CapaUrl { get; set; }
        public Guid? UltimaAulaId { get; set; }
        public Guid DonoId { get; set; }
        public bool TemOutrosInscritos { get; set; }
    }

    private const string SelectResumo = """
        SELECT c.id, c.titulo, c.descricao, c.status, c.origem, c.visibilidade, g.nome AS genero,
               c.total_aulas, c.aulas_geradas, c.minutos_estimados,
               i.percentual, (i.id IS NOT NULL) AS inscrito, (i.concluida_em IS NOT NULL) AS concluido,
               CASE WHEN ca.status = 'pronto' THEN '/api/arquivos/' || ca.id END AS capa_url,
               i.ultima_aula_id, c.dono_id,
               EXISTS (SELECT 1 FROM courseai.inscricao o
                       WHERE o.curso_id = c.id AND o.usuario_id <> @UsuarioId AND o.cancelada_em IS NULL) AS tem_outros_inscritos
        FROM courseai.curso c
        JOIN courseai.genero g ON g.id = c.genero_id
        LEFT JOIN courseai.arquivo ca ON ca.id = c.capa_arquivo_id
        """;

    private static CursoResumo ParaResumo(LinhaResumo l, Guid usuarioId, bool ehAdmin)
    {
        var contexto = new ContextoCurso(
            EhDono: l.DonoId == usuarioId, EhAdmin: ehAdmin, Inscrito: l.Inscrito,
            TemOutrosInscritos: l.TemOutrosInscritos, Status: l.Status, Visibilidade: l.Visibilidade,
            DaPlataforma: l.Origem == "plataforma");
        return new CursoResumo(
            l.Id, l.Titulo, l.Descricao, l.Status, l.Origem, l.Visibilidade, l.Genero,
            l.TotalAulas, l.AulasGeradas, l.MinutosEstimados, l.Percentual, l.Inscrito, l.Concluido, l.CapaUrl,
            l.UltimaAulaId, PermissoesCurso.Calcular(contexto), contexto.EhDono);
    }

    public async Task<IReadOnlyList<CursoResumo>> ListarInscritos(Guid usuarioId, bool ehAdmin, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var linhas = await conexao.QueryAsync<LinhaResumo>($"""
            {SelectResumo}
            JOIN courseai.inscricao i ON i.curso_id = c.id AND i.usuario_id = @UsuarioId AND i.cancelada_em IS NULL
            WHERE c.status <> 'arquivado'
            ORDER BY coalesce(i.concluida_em, 'infinity') DESC, c.atualizado_em DESC
            """, new { UsuarioId = usuarioId });
        return linhas.Select(l => ParaResumo(l, usuarioId, ehAdmin)).ToList();
    }

    public async Task<IReadOnlyList<CursoResumo>> ListarComunidade(Guid usuarioId, bool ehAdmin, string? busca, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var linhas = await conexao.QueryAsync<LinhaResumo>($"""
            {SelectResumo}
            LEFT JOIN courseai.inscricao i ON i.curso_id = c.id AND i.usuario_id = @UsuarioId AND i.cancelada_em IS NULL
            WHERE c.visibilidade = 'publico' AND c.status = 'completo'
              AND (@Busca IS NULL
                   OR c.busca @@ plainto_tsquery('portuguese', courseai.sem_acento(@Busca))
                   OR c.titulo ILIKE '%' || @Busca || '%')
            ORDER BY c.publicado_em DESC NULLS LAST
            LIMIT 60
            """, new { UsuarioId = usuarioId, Busca = string.IsNullOrWhiteSpace(busca) ? null : busca.Trim() });
        return linhas.Select(l => ParaResumo(l, usuarioId, ehAdmin)).ToList();
    }
}
