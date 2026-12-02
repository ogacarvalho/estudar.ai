using Dapper;
using Npgsql;

namespace CourseAi.Fila.Handlers;

/// <summary>Enfileira todas as aulas ainda não geradas (publicar = completar; ação "completar" do admin).</summary>
public sealed class CompletarCursoHandler(NpgsqlDataSource dataSource) : IHandlerJob
{
    public string Tipo => TiposJob.CompletarCurso;

    private sealed record AulaPendente(Guid Id, int VersaoConteudo);

    public async Task Executar(JobDb job, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        var pendentes = (await conexao.QueryAsync<AulaPendente>("""
            SELECT a.id, a.versao_conteudo FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
            WHERE m.curso_id = @AlvoId AND a.status <> 'pronta'
            ORDER BY m.ordem, a.ordem
            """, new { job.AlvoId }, transacao)).ToList();

        foreach (var aula in pendentes)
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarAula, aula.Id, FilaJobs.ChaveAula(aula.Id, aula.VersaoConteudo),
                Prioridades.Lote, transacao: transacao);

        if (pendentes.Count == 0)
            await conexao.ExecuteAsync(
                "UPDATE courseai.curso SET status = 'completo', atualizado_em = now() WHERE id = @AlvoId AND status = 'completando'",
                new { job.AlvoId }, transacao);

        await transacao.CommitAsync(ct);
    }

    public Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct) => Task.CompletedTask;
}
