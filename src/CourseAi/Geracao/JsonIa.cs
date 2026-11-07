using System.Text.Json;

namespace CourseAi.Geracao;

/// <summary>JSON trocado com a IA e gravado no banco usa snake_case (igual aos schemas).</summary>
public static class JsonIa
{
    public static readonly JsonSerializerOptions Opcoes = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        PropertyNameCaseInsensitive = true,
    };

    public static JsonElement Schema(string json) => JsonDocument.Parse(json).RootElement.Clone();

    public static T Ler<T>(JsonElement json) =>
        json.Deserialize<T>(Opcoes) ?? throw new JsonException($"JSON vazio para {typeof(T).Name}.");

    public static string Escrever<T>(T valor) => JsonSerializer.Serialize(valor, Opcoes);
}
