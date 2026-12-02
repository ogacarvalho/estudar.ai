using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Anthropic;
using Anthropic.Models.Messages;

namespace CourseAi.Geracao.Ia;

/// <summary>Cliente real: Claude via SDK oficial, com saída estruturada e cache de prompt no system.</summary>
public sealed class ClienteClaude(AnthropicClient cliente) : IClienteIa
{
    public string Nome => "claude";

    public async Task<RespostaIa> GerarJson(ChamadaIa chamada, CancellationToken ct)
    {
        var cronometro = Stopwatch.StartNew();

        var system = chamada.System
            .Select(texto => new TextBlockParam { Text = texto, CacheControl = new CacheControlEphemeral() })
            .ToList();

        Message resposta;
        try
        {
            resposta = await cliente.Messages.Create(new MessageCreateParams
            {
                Model = chamada.Modelo,
                MaxTokens = chamada.MaxTokens,
                System = system,
                Messages = [new UserMessageParam { Content = chamada.Mensagem }],
                OutputConfig = new OutputConfig
                {
                    Effort = ConverterEsforco(chamada.Esforco),
                    Format = new JsonOutputFormat
                    {
                        Schema = chamada.Schema.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.Clone()),
                    },
                },
            }, cancellationToken: ct);
        }
        catch (Anthropic.Exceptions.AnthropicBadRequestException ex)
        {
            // 400 = requisição inválida (ex.: schema grande demais): repetir igual não resolve.
            throw new ErroIaException($"A API recusou a requisição: {ex.Message}", permanente: true)
            {
                SchemaGrandeDemais = ex.Message.Contains("grammar is too large", StringComparison.OrdinalIgnoreCase),
            };
        }

        if (resposta.StopReason == "refusal")
            throw new ErroIaException($"O modelo recusou o pedido ({resposta.StopDetails?.Category}).", permanente: true);
        if (resposta.StopReason == "max_tokens")
            throw new ErroIaException($"Resposta truncada: limite de {chamada.MaxTokens} tokens atingido.");

        var texto = new StringBuilder();
        foreach (var bloco in resposta.Content)
            if (bloco.TryPickText(out TextBlock? t)) texto.Append(t.Text);

        JsonElement json;
        try
        {
            json = JsonDocument.Parse(texto.ToString()).RootElement.Clone();
        }
        catch (JsonException ex)
        {
            throw new ErroIaException($"A IA devolveu JSON inválido: {ex.Message}");
        }

        return new RespostaIa
        {
            Json = json,
            Modelo = chamada.Modelo,
            TokensEntrada = resposta.Usage.InputTokens,
            TokensSaida = resposta.Usage.OutputTokens,
            TokensCacheLeitura = resposta.Usage.CacheReadInputTokens ?? 0,
            TokensCacheEscrita = resposta.Usage.CacheCreationInputTokens ?? 0,
            DuracaoMs = (int)cronometro.ElapsedMilliseconds,
        };
    }

    private static Effort ConverterEsforco(string esforco) => esforco switch
    {
        "low" => Effort.Low,
        "high" => Effort.High,
        "max" => Effort.Max,
        _ => Effort.Medium,
    };
}
