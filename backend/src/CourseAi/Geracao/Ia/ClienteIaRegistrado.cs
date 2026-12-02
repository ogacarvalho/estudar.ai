using System.Diagnostics;
using System.Text.Json;
using CourseAi.Geracao.Orcamento;
using Dapper;
using Npgsql;

namespace CourseAi.Geracao.Ia;

/// <summary>
/// Envolve o cliente de IA e grava cada chamada completa em <c>chamada_ia</c> (pedido, resposta bruta, tokens,
/// custo, erro). É a base da ferramenta "Inspecionar" do admin. Falhar ao gravar nunca derruba a geração.
/// </summary>
public sealed class ClienteIaRegistrado(
    IClienteIa interno, NpgsqlDataSource dataSource, ServicoOrcamento orcamento, ILogger<ClienteIaRegistrado> logger) : IClienteIa
{
    public string Nome => interno.Nome;

    public async Task<RespostaIa> GerarJson(ChamadaIa chamada, CancellationToken ct)
    {
        var cronometro = Stopwatch.StartNew();
        RespostaIa resposta;
        try
        {
            resposta = await interno.GerarJson(chamada, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            await Gravar(Guid.CreateVersion7(), chamada, null, ex.Message, (int)cronometro.ElapsedMilliseconds);
            throw;
        }

        var id = Guid.CreateVersion7();
        return await Gravar(id, chamada, resposta, null, resposta.DuracaoMs) ? resposta with { RegistroId = id } : resposta;
    }

    private async Task<bool> Gravar(Guid id, ChamadaIa chamada, RespostaIa? resposta, string? erro, int duracaoMs)
    {
        try
        {
            await using var conexao = await dataSource.OpenConnectionAsync(CancellationToken.None);
            await conexao.ExecuteAsync("""
                INSERT INTO courseai.chamada_ia
                    (id, curso_id, aula_id, etapa, provedor, modelo, esforco, max_tokens, system, mensagem, schema,
                     resposta, sucesso, erro, tokens_entrada, tokens_saida, tokens_cache_leitura, tokens_cache_escrita,
                     custo_usd, duracao_ms)
                VALUES
                    (@Id, @CursoId, @AulaId, @Etapa, @Provedor, @Modelo, @Esforco, @MaxTokens, @System::jsonb, @Mensagem,
                     @Schema::jsonb, @Resposta::jsonb, @Sucesso, @Erro, @Entrada, @Saida, @CacheLeitura, @CacheEscrita,
                     @Custo, @DuracaoMs)
                """,
                new
                {
                    Id = id, chamada.CursoId, chamada.AulaId, chamada.Etapa, Provedor = interno.Nome,
                    Modelo = resposta?.Modelo ?? chamada.Modelo, chamada.Esforco, chamada.MaxTokens,
                    System = JsonSerializer.Serialize(chamada.System), chamada.Mensagem,
                    Schema = chamada.Schema.GetRawText(), Resposta = resposta?.Json.GetRawText(),
                    Sucesso = resposta is not null, Erro = erro,
                    Entrada = (int)(resposta?.TokensEntrada ?? 0), Saida = (int)(resposta?.TokensSaida ?? 0),
                    CacheLeitura = (int)(resposta?.TokensCacheLeitura ?? 0), CacheEscrita = (int)(resposta?.TokensCacheEscrita ?? 0),
                    Custo = resposta is null ? 0m : orcamento.CalcularCusto(resposta), DuracaoMs = duracaoMs,
                });
            return true;
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Não foi possível registrar a chamada de IA ({Etapa})", chamada.Etapa);
            return false;
        }
    }

    /// <summary>A triagem roda antes de o curso existir: depois de criado, as chamadas dela passam a apontar para ele.</summary>
    public static async Task VincularCurso(NpgsqlDataSource dataSource, IEnumerable<Guid> registros, Guid cursoId, CancellationToken ct)
    {
        var ids = registros.ToArray();
        if (ids.Length == 0) return;
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.chamada_ia SET curso_id = @CursoId WHERE id = ANY(@Ids) AND curso_id IS NULL",
            new { CursoId = cursoId, Ids = ids });
    }
}
