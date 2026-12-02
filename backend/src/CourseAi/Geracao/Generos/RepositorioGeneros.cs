using Dapper;
using Npgsql;

namespace CourseAi.Geracao.Generos;

public sealed class GeneroDb
{
    public Guid Id { get; set; }
    public string Slug { get; set; } = "";
    public string Nome { get; set; } = "";
    public string Descricao { get; set; } = "";
    public string[] BlocosPermitidos { get; set; } = [];
    public string EstiloImagem { get; set; } = "";
    public string OrientacoesRoteiro { get; set; } = "";
    public string OrientacoesRedator { get; set; } = "";
    public string Evitar { get; set; } = "";
    public bool ArquivoPratica { get; set; }
}

public sealed class RepositorioGeneros(NpgsqlDataSource dataSource)
{
    private const string Colunas = """
        id, slug, nome, descricao, blocos_permitidos, estilo_imagem, orientacoes_roteiro, orientacoes_redator, evitar,
        arquivo_pratica
        """;

    public async Task<IReadOnlyList<GeneroDb>> ListarAtivos(CancellationToken ct = default)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return (await conexao.QueryAsync<GeneroDb>(
            $"SELECT {Colunas} FROM courseai.genero WHERE ativo ORDER BY slug")).ToList();
    }

    public async Task<GeneroDb> Obter(Guid id, CancellationToken ct = default)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleAsync<GeneroDb>(
            $"SELECT {Colunas} FROM courseai.genero WHERE id = @id", new { id });
    }
}
