using CourseAi.Geracao.Ia;
using Dapper;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Geracao.Orcamento;

/// <summary>Custo real de cada chamada de IA e teto por curso (docs/GERACAO.md §2.2).</summary>
public sealed class ServicoOrcamento(NpgsqlDataSource dataSource, IOptions<OpcoesIa> opcoes)
{
    public decimal CalcularCusto(RespostaIa resposta)
    {
        if (!opcoes.Value.Precos.TryGetValue(resposta.Modelo, out var preco)) return 0m;
        const decimal milhao = 1_000_000m;
        return (resposta.TokensEntrada * preco.Entrada
              + resposta.TokensSaida * preco.Saida
              + resposta.TokensCacheLeitura * preco.CacheLeitura
              + resposta.TokensCacheEscrita * preco.CacheEscrita) / milhao;
    }

    /// <summary>Registra a chamada em <c>uso_ia</c> e soma o custo no curso (se houver).</summary>
    public async Task Registrar(Guid? cursoId, string etapa, RespostaIa resposta, CancellationToken ct = default)
    {
        var custo = CalcularCusto(resposta);
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        await conexao.ExecuteAsync("""
            INSERT INTO courseai.uso_ia
                (id, curso_id, etapa, modelo, tokens_entrada, tokens_saida, tokens_cache_leitura, custo_usd, duracao_ms)
            VALUES
                (@Id, @CursoId, @Etapa, @Modelo, @Entrada, @Saida, @CacheLeitura, @Custo, @DuracaoMs)
            """,
            new
            {
                Id = Guid.CreateVersion7(), CursoId = cursoId, Etapa = Etapas.ParaRegistro(etapa), resposta.Modelo,
                Entrada = (int)(resposta.TokensEntrada + resposta.TokensCacheEscrita), Saida = (int)resposta.TokensSaida,
                CacheLeitura = (int)resposta.TokensCacheLeitura, Custo = custo, resposta.DuracaoMs,
            }, transacao);

        if (cursoId is not null)
            await conexao.ExecuteAsync(
                "UPDATE courseai.curso SET custo_usd = custo_usd + @Custo, atualizado_em = now() WHERE id = @CursoId",
                new { Custo = custo, CursoId = cursoId }, transacao);

        await transacao.CommitAsync(ct);
    }

    /// <summary>Registra um custo cobrado por unidade (ex.: imagem), sem tokens.</summary>
    public async Task RegistrarCustoFixo(Guid cursoId, string etapa, string modelo, decimal custo, CancellationToken ct = default)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);
        await conexao.ExecuteAsync("""
            INSERT INTO courseai.uso_ia (id, curso_id, etapa, modelo, custo_usd) VALUES (@Id, @CursoId, @Etapa, @Modelo, @Custo)
            """, new { Id = Guid.CreateVersion7(), CursoId = cursoId, Etapa = etapa, Modelo = modelo, Custo = custo }, transacao);
        await conexao.ExecuteAsync(
            "UPDATE courseai.curso SET custo_usd = custo_usd + @Custo, atualizado_em = now() WHERE id = @CursoId",
            new { Custo = custo, CursoId = cursoId }, transacao);
        await transacao.CommitAsync(ct);
    }

    /// <summary>A etapa só roda se o custo previsto couber no saldo do curso.</summary>
    public async Task<bool> Cabe(Guid cursoId, string etapa, CancellationToken ct = default)
    {
        var estimativa = opcoes.Value.EstimativaPorEtapa.GetValueOrDefault(etapa, 0.05m);
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.ExecuteScalarAsync<bool>(
            "SELECT custo_usd + @Estimativa <= orcamento_usd FROM courseai.curso WHERE id = @CursoId",
            new { Estimativa = estimativa, CursoId = cursoId });
    }
}
