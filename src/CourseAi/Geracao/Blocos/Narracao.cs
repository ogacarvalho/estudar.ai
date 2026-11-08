using System.Text.Json;
using System.Text.RegularExpressions;

namespace CourseAi.Geracao.Blocos;

/// <summary>
/// Texto narrado de uma aula, derivado dos blocos de forma determinística (docs/GERACAO.md §6, coluna "Narração").
/// Nenhuma chamada de IA. A mesma regra existe no frontend (narracao.ts).
/// </summary>
public static partial class Narracao
{
    public static IReadOnlyList<string> Trechos(string titulo, JsonElement conteudo) =>
        TrechosPorBloco(titulo, conteudo).Select(t => t.Texto).ToList();

    /// <summary>
    /// Trechos com o índice do bloco de origem (-1 = título), para sincronizar o destaque com o áudio, e o idioma do
    /// trecho: em cursos de idiomas (<paramref name="idiomaAlvo"/>), falas, termos e palavras estrangeiras levam o idioma
    /// ensinado para serem lidos pela voz desse idioma; o resto (null) é português.
    /// </summary>
    public static IReadOnlyList<(string Texto, int Bloco, string? Idioma)> TrechosPorBloco(
        string titulo, JsonElement conteudo, string? idiomaAlvo = null)
    {
        var trechos = new List<(string, int, string?)> { (titulo, -1, null) };
        var indice = 0;
        foreach (var b in conteudo.GetProperty("blocos").EnumerateArray())
        {
            var atual = indice++;
            var tipo = b.TryGetProperty("tipo", out var t) ? t.GetString() : null;
            trechos.AddRange(idiomaAlvo is not null && tipo is "dialogo" or "vocabulario" or "pronuncia"
                ? NoIdioma(b, tipo!, idiomaAlvo).Select(x => (x.Texto, atual, x.Idioma))
                : DoBloco(b).Select(x => (x, atual, (string?)null)));
        }
        return trechos.Where(x => !string.IsNullOrWhiteSpace(x.Item1)).ToList();
    }

    /// <summary>Blocos com conteúdo no idioma ensinado: o estrangeiro na voz do idioma, a tradução em português.</summary>
    private static IEnumerable<(string Texto, string? Idioma)> NoIdioma(JsonElement b, string tipo, string idioma)
    {
        IEnumerable<JsonElement> L(string campo) =>
            b.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];
        string T(JsonElement e, string campo) =>
            e.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

        switch (tipo)
        {
            case "dialogo":
                foreach (var f in L("falas"))
                {
                    yield return (T(f, "texto"), idioma);
                    if (T(f, "traducao").Length > 0) yield return (T(f, "traducao"), null);
                }
                break;
            case "vocabulario":
                foreach (var i in L("itens"))
                {
                    yield return (T(i, "termo"), idioma);
                    yield return ($"{T(i, "traducao")}.", null);
                }
                break;
            case "pronuncia":
                yield return ("Pronúncia:", null);
                foreach (var i in L("itens")) yield return (T(i, "palavra"), idioma);
                break;
        }
    }

    private static IEnumerable<string> DoBloco(JsonElement b)
    {
        string S(string campo) => b.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        IEnumerable<JsonElement> L(string campo) =>
            b.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];
        string T(JsonElement e, string campo) =>
            e.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

        switch (S("tipo"))
        {
            case "texto": yield return TextoPuro(S("markdown")); break;
            case "passo_a_passo":
                if (S("titulo").Length > 0) yield return S("titulo");
                var n = 0;
                foreach (var p in L("passos")) yield return $"Passo {++n}: {T(p, "titulo")}. {TextoPuro(T(p, "descricao"))}";
                break;
            case "lista_materiais":
                yield return $"{S("titulo")}: {string.Join("; ", L("itens").Select(i => string.Join(" de ", new[] { T(i, "quantidade"), T(i, "nome") }.Where(x => x.Length > 0))))}.";
                break;
            case "codigo": yield return $"{TextoPuro(S("explicacao"))} O código está na tela."; break;
            case "formula": yield return $"{S("leitura")}. {TextoPuro(S("explicacao"))}"; break;
            case "exemplo_resolvido":
                yield return $"Exemplo: {S("enunciado")}";
                foreach (var p in L("passos")) yield return TextoPuro(p.GetString() ?? "");
                yield return $"Resposta: {S("resposta")}";
                break;
            case "exercicio": yield return $"Exercício: {S("enunciado")}"; break;
            case "tabela": yield return S("titulo").Length > 0 ? $"Tabela na tela: {S("titulo")}." : "Tabela na tela."; break;
            case "atalhos": yield return "Os atalhos desta aula estão na tela."; break;
            case "vocabulario": foreach (var i in L("itens")) yield return $"{T(i, "termo")}: {T(i, "traducao")}."; break;
            case "dialogo": foreach (var f in L("falas")) yield return $"{T(f, "personagem")}: {T(f, "texto")}"; break;
            case "dica": yield return $"Dica: {TextoPuro(S("texto"))}"; break;
            case "alerta": yield return $"Atenção: {TextoPuro(S("texto"))}"; break;
            case "diagrama":
            case "imagem": yield return S("legenda"); break;
            case "resumo":
                yield return $"Resumo: {string.Join(". ", L("pontos").Select(p => p.GetString()))}";
                if (S("gancho").Length > 0) yield return S("gancho");
                break;
            case "pronuncia": yield return $"Pronúncia na tela: {string.Join(", ", L("itens").Select(i => T(i, "palavra")))}."; break;
            case "checklist": yield return $"Checklist: {string.Join("; ", L("itens").Select(p => p.GetString()))}."; break;
            case "calculadora": yield return $"Calculadora na tela: {S("titulo")}. {TextoPuro(S("explicacao"))}"; break;
            case "modelo": yield return $"Modelo para baixar: {S("titulo")}. {TextoPuro(S("descricao"))}"; break;
        }
    }

    /// <summary>Remove marcações de markdown para leitura em voz alta.</summary>
    public static string TextoPuro(string markdown)
    {
        var texto = BlocoCodigo().Replace(markdown, " ");
        texto = CodigoInline().Replace(texto, "$1");
        texto = Link().Replace(texto, "$1");
        texto = Marcacoes().Replace(texto, "");
        return Espacos().Replace(texto, " ").Trim();
    }

    [GeneratedRegex(@"```[\s\S]*?```")] private static partial Regex BlocoCodigo();
    [GeneratedRegex(@"`([^`]+)`")] private static partial Regex CodigoInline();
    [GeneratedRegex(@"\[([^\]]+)\]\([^)]+\)")] private static partial Regex Link();
    [GeneratedRegex(@"[*_#>]+")] private static partial Regex Marcacoes();
    [GeneratedRegex(@"\s+")] private static partial Regex Espacos();
}
