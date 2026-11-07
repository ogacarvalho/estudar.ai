using Dapper;
using Npgsql;

namespace CourseAi.Infra.Banco;

/// <summary>
/// Aplica, em ordem, os scripts de <c>db/migracoes/NNNN_nome.sql</c> ainda não executados.
/// Cada script roda numa transação própria. Um advisory lock impede que duas instâncias migrem ao mesmo tempo.
/// </summary>
public sealed class ExecutorMigracoes(NpgsqlDataSource dataSource, ILogger<ExecutorMigracoes> logger)
{
    private const long ChaveLock = 7_411_002_026;

    public async Task Executar(string pastaMigracoes, CancellationToken ct = default)
    {
        var scripts = Directory.GetFiles(pastaMigracoes, "*.sql")
            .Select(caminho => new { Nome = Path.GetFileNameWithoutExtension(caminho), Caminho = caminho })
            .OrderBy(s => s.Nome, StringComparer.Ordinal)
            .ToList();

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("SELECT pg_advisory_lock(@ChaveLock)", new { ChaveLock });

        try
        {
            await conexao.ExecuteAsync("""
                CREATE TABLE IF NOT EXISTS public.migracao_aplicada (
                    nome        text PRIMARY KEY,
                    aplicada_em timestamptz NOT NULL DEFAULT now()
                )
                """);

            var aplicadas = (await conexao.QueryAsync<string>("SELECT nome FROM public.migracao_aplicada")).ToHashSet();

            foreach (var script in scripts.Where(s => !aplicadas.Contains(s.Nome)))
            {
                logger.LogInformation("Aplicando migração {Migracao}", script.Nome);
                var sql = await File.ReadAllTextAsync(script.Caminho, ct);

                await using var transacao = await conexao.BeginTransactionAsync(ct);
                await conexao.ExecuteAsync(sql, transaction: transacao);
                await conexao.ExecuteAsync(
                    "INSERT INTO public.migracao_aplicada (nome) VALUES (@Nome)", new { script.Nome }, transacao);
                await transacao.CommitAsync(ct);
            }
        }
        finally
        {
            await conexao.ExecuteAsync("SELECT pg_advisory_unlock(@ChaveLock)", new { ChaveLock });
        }
    }
}
