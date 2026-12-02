using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using CourseAi.Geracao.Blocos;
using YamlDotNet.Serialization;
using YamlDotNet.Serialization.NamingConventions;

namespace CourseAi.Geracao.Generos;

public sealed record TemplateGenero(
    string Slug,
    string Nome,
    string Descricao,
    IReadOnlyList<string> BlocosPermitidos,
    string EstiloImagem,
    string OrientacoesRoteiro,
    string OrientacoesRedator,
    string Evitar,
    string HashConteudo,
    bool ArquivoPratica = false);

/// <summary>
/// Lê os templates de gênero (<c>generos/*.md</c>): front matter YAML + seções
/// "Orientações para o roteiro", "Orientações para o redator" e "Evitar".
/// Formato descrito em <c>generos/README.md</c>.
/// </summary>
public static partial class LeitorGeneros
{
    private const string SecaoRoteiro = "Orientações para o roteiro";
    private const string SecaoRedator = "Orientações para o redator";
    private const string SecaoEvitar = "Evitar";

    private static readonly IDeserializer Yaml = new DeserializerBuilder()
        .WithNamingConvention(UnderscoredNamingConvention.Instance)
        .IgnoreUnmatchedProperties()
        .Build();

    public static IReadOnlyList<TemplateGenero> LerPasta(string pasta)
    {
        var templates = Directory.GetFiles(pasta, "*.md")
            .Where(caminho => !Path.GetFileName(caminho).Equals("README.md", StringComparison.OrdinalIgnoreCase))
            .OrderBy(caminho => caminho, StringComparer.Ordinal)
            .Select(caminho => Ler(File.ReadAllText(caminho), Path.GetFileName(caminho)))
            .ToList();

        var duplicado = templates.GroupBy(t => t.Slug).FirstOrDefault(g => g.Count() > 1);
        if (duplicado is not null)
            throw new InvalidOperationException($"Slug de gênero duplicado: '{duplicado.Key}'.");

        return templates;
    }

    public static TemplateGenero Ler(string conteudo, string nomeArquivo)
    {
        conteudo = conteudo.Replace("\r\n", "\n");
        var partes = FrontMatter().Match(conteudo);
        if (!partes.Success)
            throw new FormatException($"{nomeArquivo}: front matter YAML (--- ... ---) não encontrado.");

        var cabecalho = Yaml.Deserialize<CabecalhoYaml>(partes.Groups["yaml"].Value)
            ?? throw new FormatException($"{nomeArquivo}: front matter vazio.");
        var secoes = LerSecoes(partes.Groups["corpo"].Value);

        Exigir(cabecalho.Slug, "slug", nomeArquivo);
        Exigir(cabecalho.Nome, "nome", nomeArquivo);
        Exigir(cabecalho.Descricao, "descricao", nomeArquivo);
        Exigir(cabecalho.EstiloImagem, "estilo_imagem", nomeArquivo);

        var extras = cabecalho.BlocosExtras ?? [];
        var desconhecidos = extras.Where(b => !CatalogoBlocos.Todos.Contains(b)).ToList();
        if (desconhecidos.Count > 0)
            throw new FormatException($"{nomeArquivo}: blocos desconhecidos em blocos_extras: {string.Join(", ", desconhecidos)}.");

        return new TemplateGenero(
            Slug: cabecalho.Slug!.Trim(),
            Nome: cabecalho.Nome!.Trim(),
            Descricao: cabecalho.Descricao!.Trim(),
            BlocosPermitidos: CatalogoBlocos.Base.Concat(extras).Distinct().ToList(),
            EstiloImagem: cabecalho.EstiloImagem!.Trim(),
            OrientacoesRoteiro: ObterSecao(secoes, SecaoRoteiro, nomeArquivo),
            OrientacoesRedator: ObterSecao(secoes, SecaoRedator, nomeArquivo),
            Evitar: ObterSecao(secoes, SecaoEvitar, nomeArquivo),
            HashConteudo: Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(conteudo))),
            ArquivoPratica: cabecalho.ArquivoPratica ?? false);
    }

    private static Dictionary<string, string> LerSecoes(string corpo)
    {
        var secoes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? atual = null;
        var texto = new StringBuilder();

        foreach (var linha in corpo.Split('\n'))
        {
            if (linha.StartsWith("## "))
            {
                if (atual is not null) secoes[atual] = texto.ToString().Trim();
                atual = linha[3..].Trim();
                texto.Clear();
            }
            else if (atual is not null)
            {
                texto.AppendLine(linha);
            }
        }

        if (atual is not null) secoes[atual] = texto.ToString().Trim();
        return secoes;
    }

    private static string ObterSecao(Dictionary<string, string> secoes, string nome, string arquivo) =>
        secoes.TryGetValue(nome, out var texto) && !string.IsNullOrWhiteSpace(texto)
            ? texto
            : throw new FormatException($"{arquivo}: seção '## {nome}' ausente ou vazia.");

    private static void Exigir(string? valor, string campo, string arquivo)
    {
        if (string.IsNullOrWhiteSpace(valor))
            throw new FormatException($"{arquivo}: campo '{campo}' é obrigatório.");
    }

    [GeneratedRegex(@"\A---\n(?<yaml>.*?)\n---\n(?<corpo>.*)\z", RegexOptions.Singleline)]
    private static partial Regex FrontMatter();

    private sealed class CabecalhoYaml
    {
        public string? Slug { get; set; }
        public string? Nome { get; set; }
        public string? Descricao { get; set; }
        public List<string>? BlocosExtras { get; set; }
        public string? EstiloImagem { get; set; }
        /// <summary>Cursos do gênero costumam praticar num arquivo de dados (o designer da base roda depois do roteiro).</summary>
        public bool? ArquivoPratica { get; set; }
    }
}
