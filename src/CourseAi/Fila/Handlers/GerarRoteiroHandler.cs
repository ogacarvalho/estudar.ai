using CourseAi.Geracao;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using CourseAi.Geracao.Roteiro;
using CourseAi.Infra.Armazenamento;
using Dapper;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Fila.Handlers;

/// <summary>Etapa 2: gera o roteiro e cria módulos e aulas (docs/GERACAO.md §4).</summary>
public sealed class GerarRoteiroHandler(
    NpgsqlDataSource dataSource, IClienteIa ia, RepositorioGeneros generos,
    ServicoOrcamento orcamento, IOptions<OpcoesIa> opcoes) : IHandlerJob
{
    public string Tipo => TiposJob.GerarRoteiro;

    // Classe (não record posicional): o Dapper mapeia text[] para string[] por propriedade, não por construtor.
    private sealed class CursoParaRoteiro
    {
        public Guid Id { get; set; }
        public string Status { get; set; } = "";
        public string PedidoOriginal { get; set; } = "";
        public string TituloCanonico { get; set; } = "";
        public string[] PalavrasChave { get; set; } = [];
        public Guid GeneroId { get; set; }
        public int VersaoRoteiro { get; set; }
        public string? ConfigIa { get; set; }
    }

    public async Task Executar(JobDb job, CancellationToken ct)
    {
        CursoParaRoteiro? curso;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            curso = await conexao.QuerySingleOrDefaultAsync<CursoParaRoteiro>("""
                SELECT id, status, pedido_original, titulo_canonico, palavras_chave, genero_id, versao_roteiro, config_ia::text AS config_ia
                FROM courseai.curso WHERE id = @AlvoId
                """, new { job.AlvoId });
        }
        if (curso is null || curso.Status != "gerando_roteiro") return;   // já processado ou arquivado

        if (!await orcamento.Cabe(curso.Id, Etapas.Roteiro, ct))
            throw new ErroIaException("Orçamento do curso insuficiente para gerar o roteiro.", permanente: true);

        var genero = await generos.Obter(curso.GeneroId, ct);
        var resposta = await ia.GerarJson(
            PromptRoteiro.Chamada(genero, curso.PedidoOriginal, curso.TituloCanonico, curso.PalavrasChave,
                opcoes.Value.Com(ConfigIaCurso.Ler(curso.ConfigIa)), curso.Id), ct);
        await orcamento.Registrar(curso.Id, Etapas.Roteiro, resposta, ct);

        var roteiro = LimitesRoteiro.Aplicar(JsonIa.Ler<RoteiroCurso>(resposta.Json));
        roteiro = FiltrarBlocos(roteiro, genero.BlocosPermitidos.ToHashSet());

        await Persistir(curso, roteiro, ct);
    }

    private async Task Persistir(CursoParaRoteiro curso, RoteiroCurso roteiro, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        // O curso pode ter sido arquivado enquanto a IA escrevia: nesse caso, descarta o roteiro (não desarquiva).
        var statusAtual = await conexao.ExecuteScalarAsync<string?>(
            "SELECT status FROM courseai.curso WHERE id = @Id FOR UPDATE", new { curso.Id }, transacao);
        if (statusAtual != "gerando_roteiro") return;

        // Re-gerar roteiro: a estrutura anterior é descartada.
        await conexao.ExecuteAsync("DELETE FROM courseai.modulo WHERE curso_id = @Id", new { curso.Id }, transacao);

        var aulasCriadas = new List<Guid>();
        var ordemModulo = 0;
        foreach (var modulo in roteiro.Modulos)
        {
            var moduloId = Guid.CreateVersion7();
            await conexao.ExecuteAsync(
                "INSERT INTO courseai.modulo (id, curso_id, ordem, titulo, objetivo) VALUES (@Id, @CursoId, @Ordem, @Titulo, @Objetivo)",
                new { Id = moduloId, CursoId = curso.Id, Ordem = ++ordemModulo, modulo.Titulo, modulo.Objetivo }, transacao);

            var ordemAula = 0;
            foreach (var aula in modulo.Aulas)
            {
                var aulaId = Guid.CreateVersion7();
                aulasCriadas.Add(aulaId);
                await conexao.ExecuteAsync("""
                    INSERT INTO courseai.aula (id, modulo_id, ordem, titulo, plano_json, minutos_estimados)
                    VALUES (@Id, @ModuloId, @Ordem, @Titulo, @Plano::jsonb, @Minutos)
                    """,
                    new { Id = aulaId, ModuloId = moduloId, Ordem = ++ordemAula, aula.Titulo, Plano = JsonIa.Escrever(aula), Minutos = aula.MinutosEstimados },
                    transacao);
            }
        }

        var aulas = roteiro.Modulos.SelectMany(m => m.Aulas).ToList();
        await conexao.ExecuteAsync("""
            UPDATE courseai.curso SET
                status = 'pronto', titulo = @Titulo, descricao = @Descricao, roteiro_json = @Roteiro::jsonb,
                total_aulas = @TotalAulas, aulas_geradas = 0, minutos_estimados = @Minutos, atualizado_em = now()
            WHERE id = @Id
            """,
            new
            {
                curso.Id, roteiro.Titulo, roteiro.Descricao, Roteiro = JsonIa.Escrever(roteiro),
                TotalAulas = aulas.Count, Minutos = aulas.Sum(a => a.MinutosEstimados),
            }, transacao);

        // Capa: gerada em segundo plano a partir do prompt do roteiro.
        var capaId = await RepositorioArquivos.CriarPendente(conexao, TiposArquivo.Capa, curso.Id, roteiro.Capa.PromptImagem, transacao);
        await conexao.ExecuteAsync("UPDATE courseai.curso SET capa_arquivo_id = @CapaId WHERE id = @Id",
            new { CapaId = capaId, curso.Id }, transacao);
        await FilaJobs.Enfileirar(conexao, TiposJob.GerarImagem, capaId, FilaJobs.ChaveArquivo(TiposJob.GerarImagem, capaId),
            Prioridades.PreCarga, transacao: transacao);

        // Pré-carga: a primeira aula começa a ser escrita antes de o aluno abrir.
        // Experimentos podem pedir as N primeiras (config_ia.aulasIniciais) para comparar variantes.
        var iniciais = Math.Max(1, ConfigIaCurso.Ler(curso.ConfigIa)?.AulasIniciais ?? 1);
        foreach (var aulaId in aulasCriadas.Take(iniciais))
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarAula, aulaId, FilaJobs.ChaveAula(aulaId, 1), Prioridades.PreCarga, transacao: transacao);

        await transacao.CommitAsync(ct);
    }

    private static RoteiroCurso FiltrarBlocos(RoteiroCurso roteiro, HashSet<string> permitidos) => roteiro with
    {
        Modulos = roteiro.Modulos.Select(m => m with
        {
            Aulas = m.Aulas.Select(a => a with { BlocosPlanejados = a.BlocosPlanejados.Where(permitidos.Contains).ToList() }).ToList(),
        }).ToList(),
    };

    public async Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.curso SET status = 'falhou', atualizado_em = now() WHERE id = @AlvoId AND status = 'gerando_roteiro'",
            new { job.AlvoId });
    }
}
