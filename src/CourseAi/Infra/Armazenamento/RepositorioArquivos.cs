using System.Data;
using Dapper;
using Npgsql;

namespace CourseAi.Infra.Armazenamento;

public static class TiposArquivo
{
    public const string Capa = "capa";
    public const string ImagemAula = "imagem_aula";
    public const string AudioAula = "audio_aula";
    public const string Audiolivro = "audiolivro";
    public const string Pdf = "pdf";
    public const string Certificado = "certificado";
    public const string ArquivoPratica = "arquivo_pratica";
}

public sealed class ArquivoDb
{
    public Guid Id { get; set; }
    public string Tipo { get; set; } = "";
    public string Status { get; set; } = "";
    public string Armazenamento { get; set; } = "";
    public string? Caminho { get; set; }
    public string? Mime { get; set; }
    public long? TamanhoBytes { get; set; }
    public Guid? CursoId { get; set; }
    public string? Prompt { get; set; }
    public string? Erro { get; set; }
}

/// <summary>Tabela <c>arquivo</c>: metadados de tudo o que é gerado. O conteúdo fica no <see cref="IArmazenamento"/>.</summary>
public sealed class RepositorioArquivos(NpgsqlDataSource dataSource, IArmazenamento armazenamento)
{
    private const string Colunas = "id, tipo, status, armazenamento, caminho, mime, tamanho_bytes, curso_id, prompt, erro";

    public static string UrlPublica(Guid arquivoId) => $"/api/arquivos/{arquivoId}";

    public string CaminhoFisico(ArquivoDb arquivo) =>
        armazenamento.CaminhoFisico(arquivo.Caminho ?? throw new InvalidOperationException("Arquivo ainda sem conteúdo."));

    public Task<Stream?> AbrirConteudo(ArquivoDb arquivo, CancellationToken ct) =>
        arquivo.Caminho is null ? Task.FromResult<Stream?>(null) : armazenamento.Abrir(arquivo.Caminho, ct);

    public static Task<Guid> CriarPendente(
        IDbConnection conexao, string tipo, Guid? cursoId, string? prompt, IDbTransaction? transacao = null) =>
        CriarPendenteInterno(conexao, tipo, cursoId, prompt, transacao);

    private static async Task<Guid> CriarPendenteInterno(
        IDbConnection conexao, string tipo, Guid? cursoId, string? prompt, IDbTransaction? transacao)
    {
        var id = Guid.CreateVersion7();
        await conexao.ExecuteAsync("""
            INSERT INTO courseai.arquivo (id, tipo, status, curso_id, prompt) VALUES (@Id, @Tipo, 'pendente', @CursoId, @Prompt)
            """, new { Id = id, Tipo = tipo, CursoId = cursoId, Prompt = prompt }, transacao);
        return id;
    }

    public async Task<ArquivoDb?> Obter(Guid id, CancellationToken ct = default)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleOrDefaultAsync<ArquivoDb>($"SELECT {Colunas} FROM courseai.arquivo WHERE id = @id", new { id });
    }

    /// <summary>Grava o conteúdo no armazenamento e marca o arquivo como pronto.</summary>
    public async Task SalvarConteudo(
        Guid id, string tipo, string extensao, string mime, Stream conteudo,
        string? provedor = null, decimal custo = 0m, CancellationToken ct = default)
    {
        var caminho = $"{tipo}/{id:N}.{extensao}";
        await armazenamento.Salvar(caminho, conteudo, ct);
        var tamanho = new FileInfo(armazenamento.CaminhoFisico(caminho)).Length;

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("""
            UPDATE courseai.arquivo SET status = 'pronto', armazenamento = @Armazenamento, caminho = @Caminho, mime = @Mime,
                   tamanho_bytes = @Tamanho, provedor = @Provedor, custo_usd = @Custo, erro = NULL, atualizado_em = now()
            WHERE id = @Id
            """, new { Id = id, Armazenamento = armazenamento.Nome, Caminho = caminho, Mime = mime, Tamanho = tamanho, Provedor = provedor, Custo = custo });
    }

    public async Task MarcarStatus(Guid id, string status, string? erro = null, CancellationToken ct = default)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync(
            "UPDATE courseai.arquivo SET status = @Status, erro = @Erro, atualizado_em = now() WHERE id = @Id",
            new { Id = id, Status = status, Erro = erro });
    }

    /// <summary>Exclui do armazenamento e do banco os derivados de um curso (ex.: PDF desatualizado após re-gerar).</summary>
    public async Task ExcluirDoCurso(Guid cursoId, IReadOnlyCollection<string> tipos, CancellationToken ct = default)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var arquivos = (await conexao.QueryAsync<ArquivoDb>(
            $"SELECT {Colunas} FROM courseai.arquivo WHERE curso_id = @CursoId AND tipo = ANY(@Tipos)",
            new { CursoId = cursoId, Tipos = tipos.ToArray() })).ToList();

        foreach (var arquivo in arquivos.Where(a => a.Caminho is not null))
            await armazenamento.Excluir(arquivo.Caminho!, ct);

        await conexao.ExecuteAsync(
            "DELETE FROM courseai.arquivo WHERE id = ANY(@Ids)", new { Ids = arquivos.Select(a => a.Id).ToArray() });
    }
}
