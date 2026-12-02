using CourseAi.Geracao.Professor;
using Dapper;
using Npgsql;

namespace CourseAi.Features.Caderno;

public sealed record Marcacao(
    Guid Id, Guid AulaId, int Bloco, string Trecho, int Ocorrencia, string? Nota, DateTime CriadoEm);

/// <summary>Uma aula no caderno: as marcações e as respostas guardadas do professor, na ordem do curso.</summary>
public sealed record AulaNoCaderno(
    Guid AulaId, string Titulo, int ModuloOrdem, int AulaOrdem, IReadOnlyList<Marcacao> Marcacoes, IReadOnlyList<Duvida> Duvidas);

/// <summary>Marca-texto, notas e respostas guardadas do aluno (PRODUTO.md §6.1 e §6.3). Cada um só vê o que é seu.</summary>
public sealed class RepositorioCaderno(NpgsqlDataSource dataSource)
{
    public const int MaxTrecho = 1500;
    public const int MaxNota = 2000;

    private const string ColunasMarcacao = "id, aula_id, bloco, trecho, ocorrencia, nota, criado_em";

    public async Task<IReadOnlyList<Marcacao>> DaAula(Guid usuarioId, Guid aulaId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return (await conexao.QueryAsync<Marcacao>($"""
            SELECT {ColunasMarcacao} FROM courseai.marcacao
            WHERE usuario_id = @usuarioId AND aula_id = @aulaId ORDER BY bloco, criado_em
            """, new { usuarioId, aulaId })).ToList();
    }

    public async Task<Marcacao> Criar(
        Guid usuarioId, Guid cursoId, Guid aulaId, int bloco, string trecho, int ocorrencia, string? nota, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleAsync<Marcacao>($"""
            INSERT INTO courseai.marcacao (id, usuario_id, curso_id, aula_id, bloco, trecho, ocorrencia, nota)
            VALUES (@Id, @usuarioId, @cursoId, @aulaId, @bloco, @trecho, @ocorrencia, @nota)
            RETURNING {ColunasMarcacao}
            """, new { Id = Guid.CreateVersion7(), usuarioId, cursoId, aulaId, bloco, trecho, ocorrencia, nota = Vazio(nota) });
    }

    /// <summary>Troca a nota (null ou vazia = volta a ser só marca-texto). Devolve null se a marcação não é do usuário.</summary>
    public async Task<Marcacao?> AtualizarNota(Guid usuarioId, Guid id, string? nota, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleOrDefaultAsync<Marcacao>($"""
            UPDATE courseai.marcacao SET nota = @nota, atualizado_em = now()
            WHERE id = @id AND usuario_id = @usuarioId
            RETURNING {ColunasMarcacao}
            """, new { id, usuarioId, nota = Vazio(nota) });
    }

    public async Task<bool> Apagar(Guid usuarioId, Guid id, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.ExecuteAsync(
            "DELETE FROM courseai.marcacao WHERE id = @id AND usuario_id = @usuarioId", new { id, usuarioId }) > 0;
    }

    public async Task<bool> GuardarDuvida(Guid usuarioId, Guid id, bool guardada, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.ExecuteAsync(
            "UPDATE courseai.duvida SET guardada = @guardada WHERE id = @id AND usuario_id = @usuarioId",
            new { id, usuarioId, guardada }) > 0;
    }

    /// <summary>O caderno do curso: só as aulas que têm alguma marcação ou resposta guardada, na ordem do curso.</summary>
    public async Task<IReadOnlyList<AulaNoCaderno>> DoCurso(Guid usuarioId, Guid cursoId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var marcacoes = (await conexao.QueryAsync<Marcacao>($"""
            SELECT {ColunasMarcacao} FROM courseai.marcacao
            WHERE usuario_id = @usuarioId AND curso_id = @cursoId ORDER BY bloco, criado_em
            """, new { usuarioId, cursoId })).ToLookup(m => m.AulaId);
        var duvidas = (await conexao.QueryAsync<Duvida>("""
            SELECT id, aula_id, modo, trecho, pergunta, resposta, guardada, criado_em FROM courseai.duvida
            WHERE usuario_id = @usuarioId AND curso_id = @cursoId AND guardada ORDER BY criado_em
            """, new { usuarioId, cursoId })).ToLookup(d => d.AulaId);

        var aulas = await conexao.QueryAsync<(Guid Id, string Titulo, int ModuloOrdem, int AulaOrdem)>("""
            SELECT a.id, a.titulo, m.ordem, a.ordem FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
            WHERE m.curso_id = @cursoId ORDER BY m.ordem, a.ordem
            """, new { cursoId });

        return aulas
            .Where(a => marcacoes.Contains(a.Id) || duvidas.Contains(a.Id))
            .Select(a => new AulaNoCaderno(a.Id, a.Titulo, a.ModuloOrdem, a.AulaOrdem, marcacoes[a.Id].ToList(), duvidas[a.Id].ToList()))
            .ToList();
    }

    private static string? Vazio(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();
}
