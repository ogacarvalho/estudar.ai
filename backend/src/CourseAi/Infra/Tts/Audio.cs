using System.Diagnostics;
using System.Net.Http.Json;
using Microsoft.Extensions.Options;

namespace CourseAi.Infra.Tts;

public sealed class OpcoesTts
{
    public const string Secao = "Tts";
    public string Url { get; set; } = "http://127.0.0.1:8880";
    /// <summary>
    /// Uma voz só, do começo ao fim. Palavras estrangeiras chegam reescritas para essa voz (campo "leitura" e
    /// locutor), o que funciona para qualquer idioma, sem depender das vozes estrangeiras do Kokoro.
    /// </summary>
    public string Voz { get; set; } = "pf_dora";

    /// <summary>
    /// Vozes que o dono pode escolher para o curso (Gerenciar → Voz da narração). Só vozes nativas de português: a
    /// leitura reescrita das palavras estrangeiras pressupõe uma voz brasileira. Vazio = só a voz padrão.
    /// </summary>
    public List<VozTts> Vozes { get; set; } = [];

    /// <summary>A frase de amostra que o aluno ouve ao escolher a voz (a mesma para todas, para comparar o tom).</summary>
    public string FraseAmostra { get; set; } =
        "Olá! Eu vou ler as aulas deste curso com você. Vamos aprender juntos, no seu ritmo.";

    public double Velocidade { get; set; } = 1.0;
    public string Ffmpeg { get; set; } = "ffmpeg";

    /// <summary>Taxa do Opus em kbps: 32 kbps em mono é ótimo para voz e ~5× menor que MP3.</summary>
    public int TaxaKbps { get; set; } = 32;

    public IReadOnlyList<VozTts> VozesDisponiveis =>
        Vozes.Count > 0 ? Vozes : [new VozTts { Id = Voz, Nome = Voz, Descricao = "" }];

    public bool VozExiste(string? voz) => voz is not null && VozesDisponiveis.Any(v => v.Id == voz);

    /// <summary>A voz que o curso usa: a escolhida, se ainda estiver na lista; senão, a padrão.</summary>
    public string VozDoCurso(string? escolhida) => VozExiste(escolhida) ? escolhida! : Voz;
}

public sealed class VozTts
{
    public string Id { get; set; } = "";
    public string Nome { get; set; } = "";
    public string Descricao { get; set; } = "";
}

/// <summary>Cliente do serviço Kokoro local (API compatível com OpenAI: POST /v1/audio/speech → WAV).</summary>
public sealed class ClienteKokoro(HttpClient http, IOptions<OpcoesTts> opcoes)
{
    public async Task<byte[]> Sintetizar(string texto, string voz, CancellationToken ct)
    {
        using var resposta = await http.PostAsJsonAsync($"{opcoes.Value.Url.TrimEnd('/')}/v1/audio/speech", new
        {
            model = "kokoro",
            input = texto,
            voice = voz,
            speed = opcoes.Value.Velocidade,
            response_format = "wav",
        }, ct);

        if (!resposta.IsSuccessStatusCode)
            throw new InvalidOperationException($"Kokoro respondeu {(int)resposta.StatusCode}: {await resposta.Content.ReadAsStringAsync(ct)}");
        return await resposta.Content.ReadAsByteArrayAsync(ct);
    }
}

/// <summary>Conversão e junção de áudio com ffmpeg (instalado no sistema).</summary>
public sealed class Ffmpeg(IOptions<OpcoesTts> opcoes)
{
    /// <summary>Concatena WAVs (em ordem) e converte para Opus (.ogg), num único passo.</summary>
    public async Task ConcatenarParaOpus(IReadOnlyList<string> entradas, string saida, CancellationToken ct)
    {
        var lista = Path.Combine(Path.GetTempPath(), $"courseai-concat-{Guid.NewGuid():N}.txt");
        await File.WriteAllLinesAsync(lista, entradas.Select(e => $"file '{e.Replace("'", "'\\''")}'"), ct);
        try
        {
            await Executar(["-y", "-f", "concat", "-safe", "0", "-i", lista,
                "-ac", "1", "-c:a", "libopus", "-b:a", $"{opcoes.Value.TaxaKbps}k", "-application", "voip", saida], ct);
        }
        finally
        {
            File.Delete(lista);
        }
    }

    /// <summary>
    /// Processa uma imagem em memória (PNG, JPEG ou WebP) e devolve a saída do ffmpeg. Usado pelo PDF: recortar e
    /// comprimir as ilustrações e ler os pixels da capa para a cor do curso.
    /// </summary>
    public async Task<byte[]> ProcessarImagem(byte[] imagem, IReadOnlyList<string> argumentosSaida, CancellationToken ct)
    {
        var entrada = Path.Combine(Path.GetTempPath(), $"courseai-img-{Guid.NewGuid():N}");
        await File.WriteAllBytesAsync(entrada, imagem, ct);
        try
        {
            var info = new ProcessStartInfo(opcoes.Value.Ffmpeg)
                { RedirectStandardError = true, RedirectStandardOutput = true, UseShellExecute = false };
            foreach (var a in (string[])["-hide_banner", "-loglevel", "error", "-i", entrada]) info.ArgumentList.Add(a);
            foreach (var a in argumentosSaida) info.ArgumentList.Add(a);
            info.ArgumentList.Add("pipe:1");

            using var processo = Process.Start(info) ?? throw new InvalidOperationException("Não foi possível iniciar o ffmpeg.");
            using var saida = new MemoryStream();
            var copia = processo.StandardOutput.BaseStream.CopyToAsync(saida, ct);
            var erros = await processo.StandardError.ReadToEndAsync(ct);
            await copia;
            await processo.WaitForExitAsync(ct);
            if (processo.ExitCode != 0) throw new InvalidOperationException($"ffmpeg falhou ({processo.ExitCode}): {erros}");
            return saida.ToArray();
        }
        finally
        {
            File.Delete(entrada);
        }
    }

    private async Task Executar(IReadOnlyList<string> argumentos, CancellationToken ct)
    {
        var info = new ProcessStartInfo(opcoes.Value.Ffmpeg) { RedirectStandardError = true, UseShellExecute = false };
        info.ArgumentList.Add("-hide_banner");
        info.ArgumentList.Add("-loglevel");
        info.ArgumentList.Add("error");
        foreach (var a in argumentos) info.ArgumentList.Add(a);

        using var processo = Process.Start(info) ?? throw new InvalidOperationException("Não foi possível iniciar o ffmpeg.");
        var erros = await processo.StandardError.ReadToEndAsync(ct);
        await processo.WaitForExitAsync(ct);
        if (processo.ExitCode != 0)
            throw new InvalidOperationException($"ffmpeg falhou ({processo.ExitCode}): {erros}");
    }
}
