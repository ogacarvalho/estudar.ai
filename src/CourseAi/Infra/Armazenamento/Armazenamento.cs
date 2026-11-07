using Microsoft.Extensions.Options;

namespace CourseAi.Infra.Armazenamento;

public sealed class OpcoesArmazenamento
{
    public const string Secao = "Armazenamento";

    /// <summary>Pasta dos arquivos gerados (relativa à raiz do projeto ou absoluta).</summary>
    public string PastaLocal { get; set; } = "dados/arquivos";
}

/// <summary>Onde os arquivos gerados (imagens, áudios, PDFs) são guardados. Hoje local; depois R2/S3.</summary>
public interface IArmazenamento
{
    string Nome { get; }
    Task Salvar(string caminho, Stream conteudo, CancellationToken ct);
    Task<Stream?> Abrir(string caminho, CancellationToken ct);
    Task Excluir(string caminho, CancellationToken ct);

    /// <summary>Caminho físico para ferramentas externas (ffmpeg). Só existe no armazenamento local.</summary>
    string CaminhoFisico(string caminho);
}

public sealed class ArmazenamentoLocal(IOptions<OpcoesArmazenamento> opcoes, IHostEnvironment ambiente) : IArmazenamento
{
    private readonly string raiz = Path.GetFullPath(Path.IsPathRooted(opcoes.Value.PastaLocal)
        ? opcoes.Value.PastaLocal
        : Path.Combine(ambiente.ContentRootPath, opcoes.Value.PastaLocal));

    public string Nome => "local";

    public string CaminhoFisico(string caminho)
    {
        var completo = Path.GetFullPath(Path.Combine(raiz, caminho));
        if (!completo.StartsWith(raiz + Path.DirectorySeparatorChar, StringComparison.Ordinal))
            throw new InvalidOperationException("Caminho fora da pasta de armazenamento.");
        return completo;
    }

    public async Task Salvar(string caminho, Stream conteudo, CancellationToken ct)
    {
        var destino = CaminhoFisico(caminho);
        Directory.CreateDirectory(Path.GetDirectoryName(destino)!);
        var temporario = destino + ".tmp";
        await using (var arquivo = File.Create(temporario))
            await conteudo.CopyToAsync(arquivo, ct);
        File.Move(temporario, destino, overwrite: true);   // escrita atômica: nunca serve arquivo pela metade
    }

    public Task<Stream?> Abrir(string caminho, CancellationToken ct)
    {
        var origem = CaminhoFisico(caminho);
        return Task.FromResult<Stream?>(File.Exists(origem) ? File.OpenRead(origem) : null);
    }

    public Task Excluir(string caminho, CancellationToken ct)
    {
        var alvo = CaminhoFisico(caminho);
        if (File.Exists(alvo)) File.Delete(alvo);
        return Task.CompletedTask;
    }
}
