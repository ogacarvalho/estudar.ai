using CourseAi.Geracao;
using CourseAi.Geracao.ArquivoPratica;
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
    ServicoOrcamento orcamento, RepositorioArquivos arquivos, IOptions<OpcoesIa> opcoes, ILogger<GerarRoteiroHandler> logger) : IHandlerJob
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
        var (roteiroFinal, planilha) = genero.ArquivoPratica
            ? await PrepararArquivoPratica(curso.Id, roteiro, ct)
            : (roteiro with { ArquivoPratica = null }, null);

        if (await Persistir(curso, roteiroFinal, ct) && planilha is not null)
            await SalvarArquivoPratica(curso.Id, roteiroFinal.ArquivoPratica!.Nome, planilha, ct);
    }

    /// <summary>
    /// Arquivo de prática (gêneros com arquivo_pratica): o designer da base (chamada barata, schema pequeno) lê o
    /// roteiro e descreve abas e colunas, ou devolve vazio se o curso não usa base; o código gera os dados e calcula
    /// os fatos, que entram no roteiro salvo (as aulas usam os números reais da base). Se algo falhar, o curso segue
    /// sem arquivo.
    /// </summary>
    private async Task<(RoteiroCurso Roteiro, byte[]? Planilha)> PrepararArquivoPratica(Guid cursoId, RoteiroCurso roteiro, CancellationToken ct)
    {
        try
        {
            var resposta = await ia.GerarJson(PromptArquivoPratica.Chamada(cursoId, JsonIa.Escrever(roteiro with { ArquivoPratica = null }), opcoes.Value), ct);
            await orcamento.Registrar(cursoId, Etapas.Roteiro, resposta, ct);
            var descricao = PromptArquivoPratica.Ler(resposta.Json);
            if (descricao.Abas.Count == 0 || string.IsNullOrWhiteSpace(descricao.Nome)) return (roteiro with { ArquivoPratica = null }, null);

            var dados = GeradorArquivoPratica.Gerar(descricao, BitConverter.ToInt32(cursoId.ToByteArray(), 12));
            var comFatos = descricao with { Fatos = GeradorArquivoPratica.Fatos(descricao, dados) };
            return (roteiro with { ArquivoPratica = comFatos }, GeradorArquivoPratica.Planilha(dados));
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Não foi possível gerar o arquivo de prática do curso {Curso}", cursoId);
            return (roteiro with { ArquivoPratica = null }, null);
        }
    }

    private async Task SalvarArquivoPratica(Guid cursoId, string nome, byte[] planilha, CancellationToken ct)
    {
        Guid arquivoId;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
            arquivoId = await RepositorioArquivos.CriarPendente(conexao, TiposArquivo.ArquivoPratica, cursoId, NomeArquivo(nome));
        await using (var conteudo = new MemoryStream(planilha))
            await arquivos.SalvarConteudo(arquivoId, TiposArquivo.ArquivoPratica, "xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", conteudo, "gerador", ct: ct);
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
            await conexao.ExecuteAsync("UPDATE courseai.curso SET arquivo_pratica_id = @ArquivoId WHERE id = @CursoId",
                new { ArquivoId = arquivoId, CursoId = cursoId });
    }

    /// <summary>Nome de download seguro: o nome do roteiro, sem caracteres de caminho, com .xlsx.</summary>
    private static string NomeArquivo(string nome)
    {
        var limpo = new string(nome.Where(c => !Path.GetInvalidFileNameChars().Contains(c)).ToArray()).Trim();
        return $"{(limpo.Length == 0 ? "arquivo-de-pratica" : limpo)}.xlsx";
    }

    /// <summary>Grava a estrutura. Devolve false se o curso deixou de esperar o roteiro (ex.: foi arquivado).</summary>
    private async Task<bool> Persistir(CursoParaRoteiro curso, RoteiroCurso roteiro, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        // O curso pode ter sido arquivado enquanto a IA escrevia: nesse caso, descarta o roteiro (não desarquiva).
        var statusAtual = await conexao.ExecuteScalarAsync<string?>(
            "SELECT status FROM courseai.curso WHERE id = @Id FOR UPDATE", new { curso.Id }, transacao);
        if (statusAtual != "gerando_roteiro") return false;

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

        // Re-gerar roteiro: o arquivo de prática anterior deixa de valer (o novo, se houver, é gravado logo depois).
        await conexao.ExecuteAsync("UPDATE courseai.curso SET arquivo_pratica_id = NULL WHERE id = @Id", new { curso.Id }, transacao);

        await transacao.CommitAsync(ct);
        return true;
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
