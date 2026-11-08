using System.Text.Json;
using System.Text.RegularExpressions;
using CourseAi.Geracao.Roteiro;

namespace CourseAi.Geracao.Diagnostico;

/// <summary><c>atencao</c>: regra do prompt descumprida. <c>info</c>: vale a pena olhar.</summary>
public sealed record Aviso(string Nivel, string Texto)
{
    public static Aviso Atencao(string texto) => new("atencao", texto);
    public static Aviso Info(string texto) => new("info", texto);
}

public sealed record DiagnosticoAula(
    int Palavras, IReadOnlyDictionary<string, int> Blocos, int? BlocosNaResposta, IReadOnlyList<Aviso> Avisos);

public sealed record DiagnosticoRoteiro(
    int Modulos, int Aulas, int MinutosTotais, int AulasComImagem, int AulasComDiagrama, IReadOnlyList<Aviso> Avisos);

/// <summary>
/// Verificações automáticas e determinísticas do que a IA entregou contra as regras dos prompts
/// (docs/GERACAO.md §4–§6). Base da ferramenta Inspecionar e da avaliação de qualidade.
/// </summary>
public static partial class DiagnosticoGeracao
{
    public const int PalavrasMinimas = 350;
    public const int PalavrasMaximas = 900;

    private static readonly string[] AberturasProibidas = ["Imagine que", "Você já", "Quem nunca", "Quem já", "Nesta aula", "Olá", "Oi!", "Oi,"];

    /// <summary>Campos técnicos que não são texto lido pelo aluno (não contam palavras).</summary>
    private static readonly HashSet<string> CamposTecnicos =
        ["tipo", "arquivo_id", "prompt", "mermaid", "estilo", "nivel", "modalidade", "linguagem", "codigo", "latex"];

    /// <summary>Palavras de texto lido pelo aluno em todos os blocos.</summary>
    public static int ContarPalavras(JsonElement conteudo)
    {
        var total = 0;
        void Visitar(JsonElement e)
        {
            switch (e.ValueKind)
            {
                case JsonValueKind.Object:
                    foreach (var p in e.EnumerateObject())
                        if (!CamposTecnicos.Contains(p.Name)) Visitar(p.Value);
                    break;
                case JsonValueKind.Array:
                    foreach (var item in e.EnumerateArray()) Visitar(item);
                    break;
                case JsonValueKind.String:
                    total += Palavra().Count(e.GetString()!);
                    break;
            }
        }
        if (conteudo.TryGetProperty("blocos", out var blocos)) Visitar(blocos);
        return total;
    }

    /// <param name="blocosNaResposta">Quantos blocos a IA devolveu, antes do filtro (null se não houver registro).</param>
    public static DiagnosticoAula Aula(AulaRoteiro plano, JsonElement conteudo, int? blocosNaResposta)
    {
        var tipos = conteudo.GetProperty("blocos").EnumerateArray()
            .Select(b => b.TryGetProperty("tipo", out var t) ? t.GetString() ?? "" : "")
            .ToList();
        var contagem = tipos.GroupBy(t => t).ToDictionary(g => g.Key, g => g.Count());
        var palavras = ContarPalavras(conteudo);
        var avisos = new List<Aviso>();

        if (palavras < PalavrasMinimas) avisos.Add(Aviso.Atencao($"{palavras} palavras: abaixo da meta de {PalavrasMinimas}."));
        if (palavras > PalavrasMaximas) avisos.Add(Aviso.Atencao($"{palavras} palavras: acima da meta de {PalavrasMaximas}."));

        var abertura = conteudo.GetProperty("blocos").EnumerateArray().FirstOrDefault();
        if (abertura.ValueKind == JsonValueKind.Object && abertura.TryGetProperty("markdown", out var md)
            && AberturasProibidas.Any(f => (md.GetString() ?? "").TrimStart().StartsWith(f, StringComparison.OrdinalIgnoreCase)))
            avisos.Add(Aviso.Atencao("Abertura com fórmula proibida (\"Imagine que\", \"Você já\", \"Nesta aula\"...)."));
        if (contagem.GetValueOrDefault("exercicio") > 2) avisos.Add(Aviso.Info($"{contagem["exercicio"]} exercícios (o máximo pedido é 2)."));

        if (tipos.Count > 0 && tipos[0] != "texto") avisos.Add(Aviso.Atencao($"Começa com \"{tipos[0]}\", não com um texto (o \"porquê\")."));
        if (!tipos.Contains("resumo")) avisos.Add(Aviso.Atencao("Não tem bloco \"resumo\"."));
        else if (tipos[^1] != "resumo") avisos.Add(Aviso.Atencao($"Não termina com o resumo (o último bloco é \"{tipos[^1]}\")."));
        if (contagem.GetValueOrDefault("resumo") > 1) avisos.Add(Aviso.Info($"{contagem["resumo"]} blocos de resumo."));

        var ausentes = plano.BlocosPlanejados.Distinct().Where(b => !contagem.ContainsKey(b)).ToList();
        if (ausentes.Count > 0) avisos.Add(Aviso.Atencao($"Planejado no roteiro, mas ausente: {string.Join(", ", ausentes)}."));

        if (plano.Midia.Tipo is "diagrama" or "imagem" && !contagem.ContainsKey(plano.Midia.Tipo))
            avisos.Add(Aviso.Atencao($"O roteiro pediu {plano.Midia.Tipo}, mas a aula não tem."));

        if (contagem.GetValueOrDefault("alerta") >= 3) avisos.Add(Aviso.Info($"{contagem["alerta"]} alertas numa só aula."));

        if (blocosNaResposta is { } bruto && bruto > tipos.Count)
            avisos.Add(Aviso.Atencao($"{bruto - tipos.Count} bloco(s) da resposta descartados por tipo não permitido."));

        return new DiagnosticoAula(palavras, contagem, blocosNaResposta, avisos);
    }

    /// <param name="bruto">Roteiro como a IA devolveu, antes de <see cref="LimitesRoteiro.Aplicar"/> e do filtro de blocos.</param>
    public static DiagnosticoRoteiro Roteiro(RoteiroCurso salvo, RoteiroCurso? bruto, IReadOnlyCollection<string> blocosPermitidos)
    {
        var avisos = new List<Aviso>();
        var aulas = salvo.Modulos.SelectMany(m => m.Aulas).ToList();
        var referencia = bruto ?? salvo;
        var aulasBrutas = referencia.Modulos.SelectMany(m => m.Aulas).ToList();

        if (referencia.Modulos.Count is < LimitesRoteiro.MinModulos or > LimitesRoteiro.MaxModulos)
            avisos.Add(Aviso.Atencao($"{referencia.Modulos.Count} módulos: fora da regra de {LimitesRoteiro.MinModulos} a {LimitesRoteiro.MaxModulos}."));
        if (aulasBrutas.Count is < LimitesRoteiro.MinAulas or > LimitesRoteiro.MaxAulas)
            avisos.Add(Aviso.Atencao($"{aulasBrutas.Count} aulas: fora da regra de {LimitesRoteiro.MinAulas} a {LimitesRoteiro.MaxAulas}."));

        foreach (var m in referencia.Modulos.Where(m => m.Aulas.Count is < LimitesRoteiro.MinAulasPorModulo or > LimitesRoteiro.MaxAulasPorModulo))
            avisos.Add(Aviso.Atencao($"Módulo \"{m.Titulo}\" com {m.Aulas.Count} aulas (regra: {LimitesRoteiro.MinAulasPorModulo} a {LimitesRoteiro.MaxAulasPorModulo})."));

        var imagens = aulasBrutas.Count(a => a.Midia.Tipo == "imagem");
        if (imagens > LimitesRoteiro.MaxImagens)
            avisos.Add(Aviso.Atencao($"{imagens} aulas com imagem: o máximo é {LimitesRoteiro.MaxImagens} (as excedentes viraram diagrama)."));

        if (bruto is not null && aulasBrutas.Count > aulas.Count)
            avisos.Add(Aviso.Atencao($"{aulasBrutas.Count - aulas.Count} aula(s) cortadas pelos limites do sistema."));

        var naoPermitidos = aulasBrutas.SelectMany(a => a.BlocosPlanejados).Where(b => !blocosPermitidos.Contains(b)).Distinct().ToList();
        if (naoPermitidos.Count > 0)
            avisos.Add(Aviso.Atencao($"Blocos planejados fora do gênero (removidos): {string.Join(", ", naoPermitidos)}."));

        var foraDoTempo = aulasBrutas.Count(a => a.MinutosEstimados is < 5 or > 30);
        if (foraDoTempo > 0) avisos.Add(Aviso.Atencao($"{foraDoTempo} aula(s) com duração fora de 5 a 30 minutos."));

        var repetidos = aulas.GroupBy(a => a.Titulo.Trim().ToLowerInvariant()).Where(g => g.Count() > 1).Select(g => g.First().Titulo).ToList();
        if (repetidos.Count > 0) avisos.Add(Aviso.Atencao($"Títulos de aula repetidos: {string.Join("; ", repetidos)}."));

        if (salvo.FichaDoCurso is not { Count: > 0 })
            avisos.Add(Aviso.Info("Roteiro sem ficha do curso (fatos compartilhados entre as aulas)."));

        var notasCurtas = aulas.Count(a => Palavra().Count(a.NotasParaRedator) < 15);
        if (notasCurtas > 0) avisos.Add(Aviso.Info($"{notasCurtas} aula(s) com notas para o redator muito curtas (< 15 palavras)."));

        return new DiagnosticoRoteiro(
            salvo.Modulos.Count, aulas.Count, aulas.Sum(a => a.MinutosEstimados),
            aulas.Count(a => a.Midia.Tipo == "imagem"), aulas.Count(a => a.Midia.Tipo == "diagrama"), avisos);
    }

    [GeneratedRegex(@"[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*")]
    private static partial Regex Palavra();
}
