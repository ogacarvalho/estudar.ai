using System.Diagnostics;
using System.Net.Http.Json;
using Microsoft.Extensions.Options;

namespace CourseAi.Infra.Tts;

public sealed class OpcoesTts
{
    public const string Secao = "Tts";
    public string Url { get; set; } = "http://127.0.0.1:8880";
    public string Voz { get; set; } = "pf_dora";

    /// <summary>Voz do Kokoro por idioma ensinado (cursos de idiomas). Procura o código exato, depois o prefixo (en-US → en).</summary>
    public Dictionary<string, string> VozesPorIdioma { get; set; } = new(StringComparer.OrdinalIgnoreCase)
    {
        ["en"] = "af_heart", ["en-US"] = "af_heart", ["en-GB"] = "bf_emma", ["es"] = "ef_dora", ["fr"] = "ff_siwis",
        ["it"] = "if_sara", ["ja"] = "jf_alpha", ["zh"] = "zf_xiaobei", ["hi"] = "hf_alpha",
    };

    public string VozPara(string? idioma)
    {
        if (string.IsNullOrWhiteSpace(idioma)) return Voz;
        if (VozesPorIdioma.TryGetValue(idioma, out var exata)) return exata;
        var prefixo = idioma.Split('-', '_')[0];
        return VozesPorIdioma.TryGetValue(prefixo, out var geral) ? geral : Voz;
    }
    public double Velocidade { get; set; } = 1.0;
    public string Ffmpeg { get; set; } = "ffmpeg";

    /// <summary>Taxa do Opus em kbps: 32 kbps em mono é ótimo para voz e ~5× menor que MP3.</summary>
    public int TaxaKbps { get; set; } = 32;
}

/// <summary>Cliente do serviço Kokoro local (API compatível com OpenAI: POST /v1/audio/speech → WAV).</summary>
public sealed class ClienteKokoro(HttpClient http, IOptions<OpcoesTts> opcoes)
{
    public async Task<byte[]> Sintetizar(string texto, CancellationToken ct, string? idioma = null)
    {
        using var resposta = await http.PostAsJsonAsync($"{opcoes.Value.Url.TrimEnd('/')}/v1/audio/speech", new
        {
            model = "kokoro",
            input = texto,
            voice = opcoes.Value.VozPara(idioma),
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
