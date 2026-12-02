using CourseAi.Geracao.Ia;
using Dapper;
using Npgsql;

namespace CourseAi.Fila;

public sealed record JobDb(Guid Id, string Tipo, Guid AlvoId, int Tentativas, int MaxTentativas);

/// <summary>Um handler por tipo de job.</summary>
public interface IHandlerJob
{
    string Tipo { get; }
    Task Executar(JobDb job, CancellationToken ct);

    /// <summary>Chamado quando o job esgota as tentativas (ex.: marcar a aula como "falhou").</summary>
    Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct);
}

public sealed class OpcoesFila
{
    public const string Secao = "Fila";
    public int Concorrencia { get; set; } = 4;
    public int IntervaloVazioMs { get; set; } = 1000;
    public int TimeoutTravaMinutos { get; set; } = 10;
}

/// <summary>
/// Consome a fila do Postgres com <c>FOR UPDATE SKIP LOCKED</c> (várias tarefas e instâncias sem conflito),
/// com retry por backoff exponencial e recuperação de jobs travados.
/// </summary>
public sealed class WorkerFila(
    NpgsqlDataSource dataSource,
    IEnumerable<IHandlerJob> handlers,
    Microsoft.Extensions.Options.IOptions<OpcoesFila> opcoes,
    ILogger<WorkerFila> logger) : BackgroundService
{
    private readonly Dictionary<string, IHandlerJob> handlersPorTipo = handlers.ToDictionary(h => h.Tipo);
    private readonly string idWorker = $"{Environment.MachineName}:{Environment.ProcessId}";

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        var tarefas = Enumerable.Range(0, Math.Max(1, opcoes.Value.Concorrencia))
            .Select(i => Laco($"{idWorker}:{i}", ct))
            .Append(RecuperarTravados(ct));
        await Task.WhenAll(tarefas);
    }

    private async Task Laco(string trava, CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var job = await Pegar(trava, ct);
                if (job is null)
                {
                    await Task.Delay(opcoes.Value.IntervaloVazioMs, ct);
                    continue;
                }
                await Processar(job, ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Erro no laço do worker");
                await Task.Delay(TimeSpan.FromSeconds(5), ct);
            }
        }
    }

    private async Task<JobDb?> Pegar(string trava, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleOrDefaultAsync<JobDb>("""
            UPDATE courseai.job SET
                status = 'executando', travado_por = @Trava, travado_em = now(),
                iniciado_em = coalesce(iniciado_em, now()), tentativas = tentativas + 1
            WHERE id = (
                SELECT id FROM courseai.job
                WHERE status = 'pendente' AND disponivel_em <= now()
                ORDER BY prioridade DESC, criado_em
                FOR UPDATE SKIP LOCKED
                LIMIT 1
            )
            RETURNING id, tipo, alvo_id, tentativas, max_tentativas
            """, new { Trava = trava });
    }

    private async Task Processar(JobDb job, CancellationToken ct)
    {
        if (!handlersPorTipo.TryGetValue(job.Tipo, out var handler))
        {
            await Finalizar(job, "falhou", $"Sem handler para o tipo '{job.Tipo}'.", ct);
            return;
        }

        try
        {
            logger.LogInformation("Job {Tipo} {Alvo} (tentativa {Tentativa})", job.Tipo, job.AlvoId, job.Tentativas);
            await handler.Executar(job, ct);
            await Finalizar(job, "concluido", null, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // Desligando: devolve o job para a fila sem gastar tentativa.
            await using var conexao = await dataSource.OpenConnectionAsync(CancellationToken.None);
            await conexao.ExecuteAsync(
                "UPDATE courseai.job SET status = 'pendente', tentativas = tentativas - 1, travado_por = NULL, travado_em = NULL WHERE id = @Id",
                new { job.Id });
        }
        catch (Exception ex)
        {
            var permanente = ex is ErroIaException { Permanente: true };
            var esgotou = permanente || job.Tentativas >= job.MaxTentativas;
            logger.LogWarning(ex, "Job {Tipo} {Alvo} falhou (tentativa {Tentativa}/{Max})", job.Tipo, job.AlvoId, job.Tentativas, job.MaxTentativas);

            if (esgotou)
            {
                await Finalizar(job, "falhou", ex.Message, ct);
                await handler.AoFalharDefinitivamente(job, ex.Message, ct);
            }
            else
            {
                await using var conexao = await dataSource.OpenConnectionAsync(ct);
                await conexao.ExecuteAsync("""
                    UPDATE courseai.job SET status = 'pendente', erro = @Erro, travado_por = NULL, travado_em = NULL,
                           disponivel_em = now() + make_interval(secs => @Espera)
                    WHERE id = @Id
                    """, new { job.Id, Erro = ex.Message, Espera = Math.Pow(2, job.Tentativas) * 5 });
            }
        }
    }

    private async Task Finalizar(JobDb job, string status, string? erro, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("""
            UPDATE courseai.job SET status = @Status, erro = @Erro, finalizado_em = now(), travado_por = NULL, travado_em = NULL
            WHERE id = @Id
            """, new { job.Id, Status = status, Erro = erro });
    }

    /// <summary>Jobs em "executando" além do timeout (processo morreu no meio) voltam para a fila.</summary>
    private async Task RecuperarTravados(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await using var conexao = await dataSource.OpenConnectionAsync(ct);
                var recuperados = await conexao.ExecuteAsync("""
                    UPDATE courseai.job SET status = 'pendente', travado_por = NULL, travado_em = NULL, disponivel_em = now()
                    WHERE status = 'executando' AND travado_em < now() - make_interval(mins => @Minutos)
                    """, new { Minutos = opcoes.Value.TimeoutTravaMinutos });
                if (recuperados > 0) logger.LogWarning("{Quantidade} job(s) travado(s) devolvido(s) à fila", recuperados);

                await Task.Delay(TimeSpan.FromMinutes(1), ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Erro ao recuperar jobs travados");
                await Task.Delay(TimeSpan.FromMinutes(1), ct);
            }
        }
    }
}
