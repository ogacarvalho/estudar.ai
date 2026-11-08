using System.Text.Json;
using CourseAi.Fila;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Triagem;
using Dapper;
using Npgsql;

namespace CourseAi.Geracao.Experimentos;

/// <summary>Uma variante de configuração de IA a comparar (ex.: roteiro no Opus, aulas no Haiku).</summary>
public sealed record VarianteExperimento(
    string Rotulo, string? ModeloRoteiro = null, string? EsforcoRoteiro = null,
    string? ModeloAula = null, string? EsforcoAula = null);

public sealed record DefinicaoExperimento(
    string Nome, string Dono, int AulasIniciais, IReadOnlyList<string> Temas, IReadOnlyList<VarianteExperimento> Variantes);

/// <summary>
/// Experimentos de qualidade: o mesmo tema gerado com configurações de IA diferentes, cada variante num curso
/// privado da plataforma (sem inscrever ninguém), comparável no Inspecionar. A geração roda na fila da API.
///
/// Uso (com a API rodando, que processa a fila):
///   dotnet run --project src/CourseAi -- experimento criar caminho/definicao.json
///   dotnet run --project src/CourseAi -- experimento clonar &lt;cursoId&gt; &lt;rotulo&gt; &lt;modeloAula&gt; &lt;esforcoAula&gt; [aulas]
/// </summary>
public sealed class ServicoExperimentos(NpgsqlDataSource dataSource, ServicoTriagem triagem, ILogger<ServicoExperimentos> logger)
{
    /// <summary>Orçamento folgado: experimentos medem custo, não devem ser barrados por ele.</summary>
    private const decimal OrcamentoExperimento = 5.00m;

    public async Task ExecutarCli(string[] args, CancellationToken ct = default)
    {
        switch (args.FirstOrDefault())
        {
            case "criar" when args.Length >= 2:
                // O arquivo de definição é escrito à mão em camelCase (não é JSON da IA, que usa snake_case).
                var definicao = JsonSerializer.Deserialize<DefinicaoExperimento>(
                    await File.ReadAllTextAsync(args[1], ct), new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
                Validar(definicao);
                foreach (var (tema, rotulo, id) in await Criar(definicao, ct)) Console.WriteLine($"{id}\t{rotulo}\t{tema}");
                break;
            case "clonar" when args.Length >= 5:
                var novo = await Clonar(Guid.Parse(args[1]), new ConfigIaCurso(args[2], ModeloAula: args[3], EsforcoAula: args[4],
                    AulasIniciais: args.Length > 5 ? int.Parse(args[5]) : 3), ct);
                Console.WriteLine($"{novo}\t{args[2]}");
                break;
            default:
                Console.Error.WriteLine("Uso: experimento criar <definicao.json> | experimento clonar <cursoId> <rotulo> <modeloAula> <esforcoAula> [aulas]");
                Environment.ExitCode = 2;
                break;
        }
    }

    public async Task<List<(string Tema, string Rotulo, Guid CursoId)>> Criar(DefinicaoExperimento d, CancellationToken ct)
    {
        var donoId = await IdDoDono(d.Dono, ct);
        var criados = new List<(string, string, Guid)>();

        foreach (var tema in d.Temas)
        {
            // Uma triagem por tema, compartilhada pelas variantes (gênero, título e palavras-chave iguais para todas).
            if (await triagem.Executar(tema, donoId, ct, verificarSimilares: false) is not ResultadoTriagem.Aprovado a)
            {
                logger.LogWarning("Tema recusado pela triagem: {Tema}", tema);
                continue;
            }

            foreach (var v in d.Variantes)
            {
                var config = new ConfigIaCurso(v.Rotulo, v.ModeloRoteiro, v.EsforcoRoteiro, v.ModeloAula, v.EsforcoAula, d.AulasIniciais);
                var cursoId = Guid.CreateVersion7();
                await using var conexao = await dataSource.OpenConnectionAsync(ct);
                await using var transacao = await conexao.BeginTransactionAsync(ct);
                await conexao.ExecuteAsync("""
                    INSERT INTO courseai.curso
                        (id, dono_id, origem, genero_id, pedido_original, titulo, titulo_canonico, palavras_chave,
                         orcamento_usd, config_ia, experimento)
                    VALUES
                        (@Id, @DonoId, 'plataforma', @GeneroId, @Pedido, @Titulo, @Titulo, @Palavras,
                         @Orcamento, @Config::jsonb, @Experimento)
                    """,
                    new
                    {
                        Id = cursoId, DonoId = donoId, GeneroId = a.Genero.Id, Pedido = tema, Titulo = a.TituloCanonico,
                        Palavras = a.PalavrasChave.ToArray(), Orcamento = OrcamentoExperimento, Config = config.Escrever(),
                        Experimento = d.Nome,
                    }, transacao);
                await InscreverDono(conexao, cursoId, transacao);
                await FilaJobs.Enfileirar(conexao, TiposJob.GerarRoteiro, cursoId, FilaJobs.ChaveRoteiro(cursoId, 1),
                    Prioridades.Lote, transacao: transacao);
                await transacao.CommitAsync(ct);

                if (criados.All(c => c.Item1 != tema))
                    await ClienteIaRegistrado.VincularCurso(dataSource, a.RegistrosIa, cursoId, ct);
                criados.Add((tema, v.Rotulo, cursoId));
            }
        }
        return criados;
    }

    /// <summary>
    /// Copia o roteiro de um curso (mesma estrutura e mesmos planos de aula) para um curso novo com outra configuração
    /// de aula. Isola o efeito do modelo da aula: o roteiro é idêntico.
    /// </summary>
    public async Task<Guid> Clonar(Guid origemId, ConfigIaCurso config, CancellationToken ct)
    {
        var novoId = Guid.CreateVersion7();
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        var copiados = await conexao.ExecuteAsync("""
            INSERT INTO courseai.curso
                (id, dono_id, origem, visibilidade, status, genero_id, pedido_original, titulo, titulo_canonico, descricao,
                 palavras_chave, roteiro_json, total_aulas, minutos_estimados, capa_arquivo_id, orcamento_usd, config_ia, experimento)
            SELECT @NovoId, dono_id, 'plataforma', 'privado', 'pronto', genero_id, pedido_original, titulo, titulo_canonico, descricao,
                   palavras_chave, roteiro_json, total_aulas, minutos_estimados, capa_arquivo_id, @Orcamento, @Config::jsonb, experimento
            FROM courseai.curso WHERE id = @OrigemId AND roteiro_json IS NOT NULL
            """, new { NovoId = novoId, OrigemId = origemId, Orcamento = OrcamentoExperimento, Config = config.Escrever() }, transacao);
        if (copiados == 0) throw new InvalidOperationException("Curso de origem não encontrado ou ainda sem roteiro.");
        await InscreverDono(conexao, novoId, transacao);

        var modulos = await conexao.QueryAsync<(Guid Id, int Ordem, string Titulo, string Objetivo)>(
            "SELECT id, ordem, titulo, objetivo FROM courseai.modulo WHERE curso_id = @OrigemId ORDER BY ordem", new { OrigemId = origemId }, transacao);

        var aulasNovas = new List<Guid>();
        foreach (var m in modulos)
        {
            var moduloId = Guid.CreateVersion7();
            await conexao.ExecuteAsync(
                "INSERT INTO courseai.modulo (id, curso_id, ordem, titulo, objetivo) VALUES (@Id, @CursoId, @Ordem, @Titulo, @Objetivo)",
                new { Id = moduloId, CursoId = novoId, m.Ordem, m.Titulo, m.Objetivo }, transacao);

            var aulas = await conexao.QueryAsync<(int Ordem, string Titulo, string Plano, int Minutos)>("""
                SELECT ordem, titulo, plano_json::text, minutos_estimados FROM courseai.aula WHERE modulo_id = @ModuloId ORDER BY ordem
                """, new { ModuloId = m.Id }, transacao);
            foreach (var a in aulas)
            {
                var aulaId = Guid.CreateVersion7();
                aulasNovas.Add(aulaId);
                await conexao.ExecuteAsync("""
                    INSERT INTO courseai.aula (id, modulo_id, ordem, titulo, plano_json, minutos_estimados)
                    VALUES (@Id, @ModuloId, @Ordem, @Titulo, @Plano::jsonb, @Minutos)
                    """, new { Id = aulaId, ModuloId = moduloId, a.Ordem, a.Titulo, a.Plano, a.Minutos }, transacao);
            }
        }

        foreach (var aulaId in aulasNovas.Take(Math.Max(1, config.AulasIniciais ?? 3)))
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarAula, aulaId, FilaJobs.ChaveAula(aulaId, 1), Prioridades.Lote, transacao: transacao);

        await transacao.CommitAsync(ct);
        return novoId;
    }

    /// <summary>
    /// Inscreve o admin dono no curso de teste, como a criação pela tela faz: assim o curso aparece em "Meus cursos"
    /// e na aba lateral, pronto para ser aberto e analisado.
    /// </summary>
    private static Task InscreverDono(System.Data.Common.DbConnection conexao, Guid cursoId, System.Data.Common.DbTransaction transacao) =>
        conexao.ExecuteAsync("""
            INSERT INTO courseai.inscricao (id, usuario_id, curso_id)
            SELECT @Id, dono_id, id FROM courseai.curso WHERE id = @CursoId
            """, new { Id = Guid.CreateVersion7(), CursoId = cursoId }, transacao);

    /// <summary>Uma variante sem modelo cairia em silêncio na configuração padrão: melhor recusar logo.</summary>
    private static void Validar(DefinicaoExperimento d)
    {
        if (d.AulasIniciais < 1) throw new InvalidOperationException("aulasIniciais deve ser pelo menos 1.");
        if (d.Temas.Count == 0 || d.Variantes.Count == 0) throw new InvalidOperationException("Informe temas e variantes.");
        foreach (var v in d.Variantes)
            if (v.ModeloRoteiro is null || v.EsforcoRoteiro is null || v.ModeloAula is null || v.EsforcoAula is null)
                throw new InvalidOperationException($"Variante {v.Rotulo}: informe modeloRoteiro, esforcoRoteiro, modeloAula e esforcoAula.");
    }

    private async Task<Guid> IdDoDono(string email, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.ExecuteScalarAsync<Guid?>(
                   "SELECT id FROM courseai.usuario WHERE email_normalizado = upper(@Email) AND papel = 'admin'", new { Email = email })
               ?? throw new InvalidOperationException($"Admin {email} não encontrado.");
    }
}
