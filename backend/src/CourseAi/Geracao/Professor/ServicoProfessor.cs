using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using Dapper;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Geracao.Professor;

public sealed record Duvida(
    Guid Id, Guid AulaId, string Modo, string? Trecho, string? Pergunta, string Resposta, bool Guardada, DateTime CriadoEm);

/// <summary>Dúvidas usadas hoje e o total do dia (null = sem limite, admin).</summary>
public sealed record LimiteDuvidas(int Usadas, int? Total)
{
    public bool Esgotado => Total is { } t && Usadas >= t;
}

/// <summary>O professor responde dúvidas sobre a aula (PRODUTO.md §6.2), com limite diário por plano.</summary>
public sealed class ServicoProfessor(
    NpgsqlDataSource dataSource, IClienteIa ia, ServicoOrcamento orcamento, IOptions<OpcoesIa> opcoes)
{
    /// <summary>Quantas trocas anteriores da mesma aula o professor recebe para manter o fio da conversa.</summary>
    private const int TrocasDeContexto = 4;

    /// <summary>O dia do limite segue o horário de Brasília.</summary>
    private const string InicioDoDia = "(date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')";

    public async Task<LimiteDuvidas> Limite(Guid usuarioId, bool ehAdmin, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var (usadas, plano) = await conexao.QuerySingleAsync<(int, string)>($"""
            SELECT (SELECT count(*) FROM courseai.duvida WHERE usuario_id = @usuarioId AND criado_em >= {InicioDoDia})::int,
                   (SELECT plano FROM courseai.usuario WHERE id = @usuarioId)
            """, new { usuarioId });
        return new LimiteDuvidas(usadas, ehAdmin ? null : opcoes.Value.DuvidasPorDia.GetValueOrDefault(plano, 0));
    }

    public async Task<IReadOnlyList<Duvida>> DaAula(Guid usuarioId, Guid aulaId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return (await conexao.QueryAsync<Duvida>("""
            SELECT id, aula_id, modo, trecho, pergunta, resposta, guardada, criado_em FROM courseai.duvida
            WHERE usuario_id = @usuarioId AND aula_id = @aulaId ORDER BY criado_em
            """, new { usuarioId, aulaId })).ToList();
    }

    /// <summary>Pede a resposta ao professor e guarda a dúvida. Quem chama já verificou o acesso à aula e o limite.</summary>
    public async Task<Duvida> Perguntar(
        Guid usuarioId, Guid cursoId, Guid aulaId, string modo, string? trecho, string? pergunta, CancellationToken ct)
    {
        (string Roteiro, string Titulo, string Conteudo) aula;
        List<TrocaAnterior> anteriores;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            aula = await conexao.QuerySingleAsync<(string, string, string)>("""
                SELECT c.roteiro_json::text, a.titulo, a.conteudo_json::text
                FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id JOIN courseai.curso c ON c.id = m.curso_id
                WHERE a.id = @aulaId
                """, new { aulaId });
            anteriores = (await conexao.QueryAsync<TrocaAnterior>("""
                SELECT modo, trecho, pergunta, resposta FROM (
                    SELECT modo, trecho, pergunta, resposta, criado_em FROM courseai.duvida
                    WHERE usuario_id = @usuarioId AND aula_id = @aulaId ORDER BY criado_em DESC LIMIT @limite) x
                ORDER BY criado_em
                """, new { usuarioId, aulaId, limite = TrocasDeContexto })).ToList();
        }

        var resposta = await ia.GerarJson(PromptProfessor.Chamada(
            cursoId, aulaId, aula.Roteiro, aula.Titulo, aula.Conteudo, modo, trecho, pergunta, anteriores, opcoes.Value), ct);
        var texto = resposta.Json.GetProperty("resposta").GetString()?.Trim();
        if (string.IsNullOrEmpty(texto)) throw new ErroIaException("O professor não devolveu uma resposta.");

        // O custo do professor não entra no orçamento de geração do curso: fica em uso_ia (sem curso) e na dúvida.
        await orcamento.Registrar(null, Etapas.Professor, resposta, ct);

        var duvida = new Duvida(Guid.CreateVersion7(), aulaId, modo, trecho, pergunta, texto, false, DateTime.UtcNow);
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
            await conexao.ExecuteAsync("""
                INSERT INTO courseai.duvida (id, usuario_id, curso_id, aula_id, modo, trecho, pergunta, resposta, custo_usd)
                VALUES (@Id, @UsuarioId, @CursoId, @AulaId, @Modo, @Trecho, @Pergunta, @Resposta, @Custo)
                """, new
                {
                    duvida.Id, UsuarioId = usuarioId, CursoId = cursoId, AulaId = aulaId, Modo = modo, Trecho = trecho,
                    Pergunta = pergunta, Resposta = texto, Custo = orcamento.CalcularCusto(resposta),
                });
        return duvida;
    }
}
