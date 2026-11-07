using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace CourseAi.Infra.Imagem;

public sealed class OpcoesImagem
{
    public const string Secao = "Imagem";

    /// <summary><c>auto</c>: OpenAI se houver chave, senão simulado. <c>openai</c> ou <c>simulado</c> para forçar.</summary>
    public string Provedor { get; set; } = "auto";

    /// <summary>Chave da OpenAI. Prefira user-secrets ou a variável OPENAI_API_KEY.</summary>
    public string? ChaveApi { get; set; }

    public string Modelo { get; set; } = "gpt-image-1-mini";
    public string Qualidade { get; set; } = "low";

    /// <summary>Compressão do WebP (0–100). Sem ela, a OpenAI devolve ~1,7 MB por imagem.</summary>
    public int Compressao { get; set; } = 70;

    /// <summary>Custo aproximado por imagem (US$) para o controle de orçamento. Confira a tabela oficial do provedor.</summary>
    public decimal CustoPorImagem { get; set; } = 0.01m;
}

public sealed record ImagemGerada(byte[] Bytes, string Extensao, string Mime, string Provedor, decimal Custo);

public interface IGeradorImagem
{
    string Nome { get; }
    Task<ImagemGerada> Gerar(string prompt, bool paisagem, CancellationToken ct);
}

/// <summary>OpenAI Images (POST /v1/images/generations), resposta em base64.</summary>
public sealed class GeradorImagemOpenAi(HttpClient http, OpcoesImagem opcoes, string chave) : IGeradorImagem
{
    public string Nome => "openai";

    public async Task<ImagemGerada> Gerar(string prompt, bool paisagem, CancellationToken ct)
    {
        using var requisicao = new HttpRequestMessage(HttpMethod.Post, "https://api.openai.com/v1/images/generations")
        {
            Content = JsonContent.Create(new
            {
                model = opcoes.Modelo,
                prompt,
                quality = opcoes.Qualidade,
                size = paisagem ? "1536x1024" : "1024x1024",
                output_format = "webp",
                output_compression = opcoes.Compressao,
                n = 1,
            }),
        };
        requisicao.Headers.Authorization = new AuthenticationHeaderValue("Bearer", chave);

        using var resposta = await http.SendAsync(requisicao, ct);
        var corpo = await resposta.Content.ReadAsStringAsync(ct);
        if (!resposta.IsSuccessStatusCode)
            throw new InvalidOperationException($"OpenAI Images respondeu {(int)resposta.StatusCode}: {corpo[..Math.Min(corpo.Length, 400)]}");

        using var json = JsonDocument.Parse(corpo);
        var base64 = json.RootElement.GetProperty("data")[0].GetProperty("b64_json").GetString()
                     ?? throw new InvalidOperationException("OpenAI Images não devolveu a imagem.");
        return new ImagemGerada(Convert.FromBase64String(base64), "webp", "image/webp", $"openai:{opcoes.Modelo}", opcoes.CustoPorImagem);
    }
}

/// <summary>Imagem de exemplo (SVG com gradiente e a descrição), sem custo. Para desenvolver sem chave.</summary>
public sealed class GeradorImagemSimulado : IGeradorImagem
{
    public string Nome => "simulado";

    public Task<ImagemGerada> Gerar(string prompt, bool paisagem, CancellationToken ct)
    {
        var (largura, altura) = paisagem ? (1536, 1024) : (1024, 1024);
        // Cor derivada do prompt: imagens diferentes ficam visualmente distintas.
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(prompt));
        var matiz = hash[0] * 360 / 255;
        var texto = System.Security.SecurityElement.Escape(prompt.Length > 90 ? prompt[..90] + "…" : prompt);

        // Só cores sólidas em hexadecimal: o renderizador de SVG do PDF não entende hsl() nem gradientes.
        var svg = $"""
            <svg xmlns="http://www.w3.org/2000/svg" width="{largura}" height="{altura}" viewBox="0 0 {largura} {altura}">
              <rect width="{largura}" height="{altura}" fill="{Hex(matiz, 0.45, 0.25)}"/>
              <circle cx="{largura * 0.2}" cy="{altura * 0.85}" r="{altura * 0.35}" fill="{Hex((matiz + 60) % 360, 0.55, 0.38)}"/>
              <circle cx="{largura * 0.78}" cy="{altura * 0.3}" r="{altura * 0.22}" fill="#10b981" opacity="0.25"/>
              <text x="64" y="{altura - 112}" font-family="sans-serif" font-size="30" fill="#ffffff" opacity="0.9">Imagem simulada</text>
              <text x="64" y="{altura - 64}" font-family="sans-serif" font-size="24" fill="#ffffff" opacity="0.7">{texto}</text>
            </svg>
            """;
        return Task.FromResult(new ImagemGerada(Encoding.UTF8.GetBytes(svg), "svg", "image/svg+xml", "simulado", 0m));
    }

    /// <summary>HSL → #RRGGBB.</summary>
    private static string Hex(int matiz, double saturacao, double luminosidade)
    {
        var c = (1 - Math.Abs(2 * luminosidade - 1)) * saturacao;
        var x = c * (1 - Math.Abs(matiz / 60.0 % 2 - 1));
        var m = luminosidade - c / 2;
        var (r, g, b) = (matiz / 60) switch
        {
            0 => (c, x, 0d), 1 => (x, c, 0d), 2 => (0d, c, x),
            3 => (0d, x, c), 4 => (x, 0d, c), _ => (c, 0d, x),
        };
        return $"#{(int)Math.Round((r + m) * 255):X2}{(int)Math.Round((g + m) * 255):X2}{(int)Math.Round((b + m) * 255):X2}";
    }
}
