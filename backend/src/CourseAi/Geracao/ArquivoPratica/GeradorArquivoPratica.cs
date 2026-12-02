using System.Globalization;
using System.Text.Json.Serialization;
using ClosedXML.Excel;

namespace CourseAi.Geracao.ArquivoPratica;

/// <summary>
/// Uma coluna da base de prática. O sentido de <see cref="Parametros"/> depende do tipo (um campo só deixa o schema do
/// roteiro pequeno o bastante para a saída estruturada):
/// lista → os valores possíveis (com pelo menos tantos valores quanto linhas, um por linha, em ordem: é um cadastro,
/// e listas da mesma aba ficam alinhadas, ex.: Produto e Categoria); inteiro / decimal / moeda → [mínimo, máximo]; data → [início, fim] (AAAA-MM-DD);
/// sequencia → [primeiro número] (ex.: códigos); referencia → ["Aba.Coluna"]; calculada → [expressão com as colunas
/// entre colchetes]. Calculadas não vão para o arquivo (é o aluno que as cria); servem para os fatos.
/// <see cref="Soma"/>: se o total da coluna tem sentido (valor de cada venda sim; preço unitário, idade, nota não). Quem
/// decide é o designer, que conhece o cenário; descrições antigas, sem o campo, são tratadas como somáveis.
/// </summary>
public sealed record ColunaPratica(string Nome, string Tipo, List<string>? Parametros = null, bool? Soma = null)
{
    private string? P(int i) => Parametros is { } p && p.Count > i && !string.IsNullOrWhiteSpace(p[i]) ? p[i].Trim() : null;
    private static double? Numero(string? s) =>
        double.TryParse(s?.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var n) ? n : null;

    // Derivados de Parametros: não são gravados no roteiro (o redator recebe o roteiro inteiro a cada aula).
    [JsonIgnore] public List<string>? Valores => Tipo == "lista" ? Parametros?.Where(v => !string.IsNullOrWhiteSpace(v)).ToList() : null;
    [JsonIgnore] public double? Minimo => Tipo is "inteiro" or "decimal" or "moeda" or "sequencia" ? Numero(P(0)) : null;
    [JsonIgnore] public double? Maximo => Tipo is "inteiro" or "decimal" or "moeda" ? Numero(P(1)) : null;
    [JsonIgnore] public string? Inicio => Tipo == "data" ? P(0) : null;
    [JsonIgnore] public string? Fim => Tipo == "data" ? P(1) : null;
    [JsonIgnore] public string? Referencia => Tipo == "referencia" ? P(0) : null;
    [JsonIgnore] public string? Expressao => Tipo == "calculada" ? P(0) : null;
}

public sealed record AbaPratica(string Nome, int Linhas, List<ColunaPratica> Colunas);

/// <summary>
/// O arquivo de dados que o aluno baixa e usa nas aulas (planilhas, análise de dados, finanças). O roteiro descreve
/// a base; o código gera os dados e calcula os <see cref="Fatos"/>, que as aulas usam: os números das aulas vêm dos
/// dados, não da imaginação do redator.
/// </summary>
public sealed record ArquivoPraticaRoteiro(string Nome, string Descricao, List<AbaPratica> Abas, List<string>? Fatos = null);

/// <summary>Dados gerados: cada aba com as colunas (inclusive calculadas) e as linhas de valores.</summary>
public sealed record DadosPratica(IReadOnlyList<(AbaPratica Aba, IReadOnlyList<object?[]> Linhas)> Abas);

public static class GeradorArquivoPratica
{
    public const int MaxLinhas = 500;
    public const int MaxAbas = 4;
    public const int MaxColunas = 12;
    private static readonly CultureInfo Br = CultureInfo.GetCultureInfo("pt-BR");

    /// <summary>
    /// Gera os dados de forma determinística: a mesma descrição e a mesma semente dão sempre a mesma base. Abas que só
    /// são referenciadas (ex.: Produtos) saem antes das que as referenciam (ex.: Vendas).
    /// </summary>
    public static DadosPratica Gerar(ArquivoPraticaRoteiro arquivo, int semente)
    {
        var aleatorio = new Random(semente);
        var abas = arquivo.Abas.Take(MaxAbas)
            .Select(a => a with { Linhas = Math.Clamp(a.Linhas, 1, MaxLinhas), Colunas = a.Colunas.Take(MaxColunas).ToList() })
            .ToList();
        var ordem = abas.OrderBy(a => a.Colunas.Any(c => c.Tipo == "referencia") ? 1 : 0).ToList();
        var geradas = new Dictionary<string, (AbaPratica Aba, List<object?[]> Linhas)>(StringComparer.OrdinalIgnoreCase);

        foreach (var aba in ordem)
        {
            var linhas = new List<object?[]>();
            for (var i = 0; i < aba.Linhas; i++)
            {
                var linha = new object?[aba.Colunas.Count];
                // Referências à mesma aba numa linha vêm do mesmo registro (Código e Preço do mesmo produto).
                var registros = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                for (var c = 0; c < aba.Colunas.Count; c++)
                    linha[c] = Valor(aba.Colunas[c], i, aba.Linhas, aleatorio, geradas, registros);
                // Calculadas por último: dependem das outras colunas da mesma linha.
                for (var c = 0; c < aba.Colunas.Count; c++)
                    if (aba.Colunas[c].Tipo == "calculada")
                        linha[c] = Calcular(aba.Colunas[c].Expressao, aba.Colunas, linha, registros, geradas);
                linhas.Add(linha);
            }
            // Datas em ordem, como num relatório real (a primeira coluna de data manda na ordem das linhas).
            var data = aba.Colunas.FindIndex(c => c.Tipo == "data");
            if (data >= 0) linhas = linhas.OrderBy(l => l[data] as DateTime?).ToList();
            // Sequências (nº do pedido) seguem a ordem final das linhas.
            for (var c = 0; c < aba.Colunas.Count; c++)
                if (aba.Colunas[c].Tipo == "sequencia")
                    for (var i = 0; i < linhas.Count; i++) linhas[i][c] = (int)(aba.Colunas[c].Minimo ?? 1) + i;
            geradas[aba.Nome] = (aba, linhas);
        }

        return new DadosPratica(abas.Select(a => (geradas[a.Nome].Aba, (IReadOnlyList<object?[]>)geradas[a.Nome].Linhas)).ToList());
    }

    private static object? Valor(ColunaPratica coluna, int indice, int linhasDaAba, Random aleatorio,
        Dictionary<string, (AbaPratica Aba, List<object?[]> Linhas)> geradas, Dictionary<string, int> registros)
    {
        double Entre(double padraoMin, double padraoMax)
        {
            var min = coluna.Minimo ?? padraoMin;
            var max = Math.Max(min, coluna.Maximo ?? padraoMax);
            return min + aleatorio.NextDouble() * (max - min);
        }

        switch (coluna.Tipo)
        {
            case "lista":
                if (coluna.Valores is not { Count: > 0 } v) return null;
                // Cadastro (valores suficientes para todas as linhas): um por linha, em ordem, sem repetir. Senão, sorteio.
                return v.Count >= linhasDaAba ? v[indice] : v[aleatorio.Next(v.Count)];
            case "inteiro":
                return (int)Math.Round(Entre(1, 10));
            case "decimal":
            case "moeda":
                return Math.Round(Entre(1, 100), 2);
            case "sequencia":
                return (int)(coluna.Minimo ?? 1) + indice;
            case "data":
                var inicio = DataOu(coluna.Inicio, new DateTime(2026, 1, 1));
                var fim = DataOu(coluna.Fim, inicio.AddDays(30));
                if (fim < inicio) fim = inicio;
                return inicio.AddDays(aleatorio.Next((fim - inicio).Days + 1));
            case "referencia":
                var partes = (coluna.Referencia ?? "").Split('.', 2);
                if (partes.Length == 2 && geradas.TryGetValue(partes[0].Trim(), out var origem))
                {
                    var c = origem.Aba.Colunas.FindIndex(x => x.Nome.Equals(partes[1].Trim(), StringComparison.OrdinalIgnoreCase));
                    if (c >= 0 && origem.Linhas.Count > 0)
                    {
                        if (!registros.TryGetValue(partes[0].Trim(), out var registro))
                            registros[partes[0].Trim()] = registro = aleatorio.Next(origem.Linhas.Count);
                        return origem.Linhas[registro][c];
                    }
                }
                return null;
            default:
                return null;
        }
    }

    private static DateTime DataOu(string? texto, DateTime padrao) =>
        DateTime.TryParse(texto, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d.Date : padrao;

    /// <summary>
    /// Expressão com colunas entre colchetes: [Quantidade] * [Preço unitário]. Pode usar colunas do cadastro que a linha
    /// referencia ([Quantidade] * [Produtos.Preço]): o valor vem do mesmo registro do código da linha, como um PROCX.
    /// Erro de expressão = vazio.
    /// </summary>
    private static object? Calcular(string? expressao, List<ColunaPratica> colunas, object?[] linha,
        Dictionary<string, int> registros, Dictionary<string, (AbaPratica Aba, List<object?[]> Linhas)> geradas)
    {
        if (string.IsNullOrWhiteSpace(expressao)) return null;
        var valores = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        void Guardar(string nome, object? valor)
        {
            if (valor is int n) valores[nome] = n;
            else if (valor is double d) valores[nome] = d;
        }
        foreach (var (nomeAba, registro) in registros)
            if (geradas.TryGetValue(nomeAba, out var origem))
                for (var i = 0; i < origem.Aba.Colunas.Count; i++)
                    Guardar($"{origem.Aba.Nome}.{origem.Aba.Colunas[i].Nome}", origem.Linhas[registro][i]);
        for (var i = 0; i < colunas.Count; i++) Guardar(colunas[i].Nome, linha[i]);
        var resultado = ExpressaoPratica.Avaliar(expressao, valores);
        return resultado is { } r && double.IsFinite(r) ? Math.Round(r, 2) : null;
    }

    /// <summary>
    /// Os fatos da base, em frases curtas, para as aulas usarem os números certos: tamanho de cada aba, período,
    /// contagens por categoria, somas e médias, e somas por categoria (ex.: total por região).
    /// </summary>
    public static List<string> Fatos(ArquivoPraticaRoteiro arquivo, DadosPratica dados)
    {
        var fatos = new List<string>();
        foreach (var (aba, linhas) in dados.Abas)
        {
            var visiveis = aba.Colunas.Where(c => c.Tipo != "calculada").Select(c => c.Nome);
            fatos.Add($"Aba {aba.Nome}: {linhas.Count} linhas de dados (linha 1 é o cabeçalho; dados da linha 2 à {linhas.Count + 1}). Colunas: {string.Join(", ", visiveis)}.");

            // Em reais: moeda, referência a uma coluna em reais (Preço vindo de Produtos) e calculada que usa alguma
            // delas (ex.: [Quantidade] * [Preço unitário]).
            bool Reais(ColunaPratica c) => c.Tipo == "moeda" || c.Tipo == "referencia" && Origem(c, dados) is { Tipo: "moeda" };
            bool Usa(ColunaPratica calculada, string nome) =>
                (calculada.Expressao ?? "").Contains($"[{nome}]", StringComparison.OrdinalIgnoreCase);
            var moeda = aba.Colunas.Select(c => Reais(c) || c.Tipo == "calculada" && (
                aba.Colunas.Any(o => Reais(o) && Usa(c, o.Nome))
                || dados.Abas.Any(a => a.Aba.Colunas.Any(o => o.Tipo == "moeda" && Usa(c, $"{a.Aba.Nome}.{o.Nome}"))))).ToArray();
            string F(object? v, int c) => aba.Colunas[c].Tipo == "sequencia" ? Texto(v) : Formatar(v, moeda[c]);

            var categorias = new List<int>();
            var numericas = new List<int>();
            for (var c = 0; c < aba.Colunas.Count; c++)
            {
                var coluna = aba.Colunas[c];
                var distintos = linhas.Select(l => l[c]).Where(v => v is not null).Distinct().Count();
                // Agrupa por colunas com poucos valores que se repetem (Região, Canal); num cadastro, em que cada valor
                // aparece uma vez (Vendedor), agrupar não diz nada.
                if (coluna.Tipo is "lista" or "referencia" && distintos is > 1 and <= 12 && distintos < linhas.Count) categorias.Add(c);
                if (coluna.Tipo is "inteiro" or "decimal" or "moeda" or "calculada") numericas.Add(c);
                if (coluna.Tipo == "data" && linhas.Count > 0)
                {
                    var datas = linhas.Select(l => l[c]).OfType<DateTime>().ToList();
                    if (datas.Count > 0) fatos.Add($"{aba.Nome}.{coluna.Nome}: de {datas.Min():dd/MM/yyyy} a {datas.Max():dd/MM/yyyy}.");
                }
            }

            foreach (var c in categorias.Take(4))
            {
                var contagem = linhas.GroupBy(l => Texto(l[c])).OrderBy(g => g.Key, StringComparer.Ordinal)
                    .Select(g => $"{g.Key} {g.Count()}");
                fatos.Add($"Linhas por {aba.Colunas[c].Nome} ({aba.Nome}): {string.Join("; ", contagem)}.");
            }

            foreach (var n in numericas.Take(4))
            {
                var coluna = aba.Colunas[n];
                var valores = linhas.Select(l => Numero(l[n])).OfType<double>().ToList();
                if (valores.Count == 0) continue;
                var nome = coluna.Tipo == "calculada" ? $"{coluna.Nome} (calculada: {coluna.Expressao}; o aluno cria esta coluna)" : coluna.Nome;
                // Total só onde ele tem sentido; nas demais (preço unitário, idade), média, mínimo e máximo.
                var somavel = coluna.Soma ?? true;
                var soma = somavel ? $"soma {F(valores.Sum(), n)}; " : "";
                fatos.Add($"{aba.Nome}.{nome}: {soma}média {F(valores.Average(), n)}; mínimo {F(valores.Min(), n)}; máximo {F(valores.Max(), n)}.");

                foreach (var c in categorias.Take(3))
                {
                    var grupos = linhas.GroupBy(l => Texto(l[c])).OrderBy(g => g.Key, StringComparer.Ordinal);
                    var porCategoria = grupos.Select(g =>
                    {
                        var v = g.Select(l => Numero(l[n])).OfType<double>().ToList();
                        return $"{g.Key} {F(v.Count == 0 ? 0 : somavel ? v.Sum() : v.Average(), n)}";
                    });
                    fatos.Add($"{(somavel ? "Soma" : "Média")} de {coluna.Nome} por {aba.Colunas[c].Nome}: {string.Join("; ", porCategoria)}.");
                }
            }

            // As primeiras linhas, para exemplos e exercícios que citam uma linha específica.
            // Com o registro do cadastro que a linha referencia, para o exemplo de busca citar o resultado certo.
            foreach (var (linha, i) in linhas.Take(3).Select((l, i) => (l, i)))
                fatos.Add($"{aba.Nome}, linha {i + 2}: {string.Join("; ", aba.Colunas.Select((c, j) => $"{c.Nome} = {F(linha[j], j)}"))}"
                          + string.Concat(aba.Colunas.Select((c, j) => Registro(c, linha[j], dados))) + ".");
        }
        return fatos;
    }

    /// <summary>" (em Produtos: Produto = Lápis; Preço = R$ 2,90)": o registro do cadastro que um código aponta.</summary>
    private static string Registro(ColunaPratica coluna, object? valor, DadosPratica dados)
    {
        if (coluna.Tipo != "referencia" || valor is null) return "";
        var partes = (coluna.Referencia ?? "").Split('.', 2);
        if (partes.Length != 2) return "";
        var (aba, linhas) = dados.Abas.FirstOrDefault(a => a.Aba.Nome.Equals(partes[0].Trim(), StringComparison.OrdinalIgnoreCase));
        if (aba is null) return "";
        var c = aba.Colunas.FindIndex(x => x.Nome.Equals(partes[1].Trim(), StringComparison.OrdinalIgnoreCase));
        var registro = c < 0 ? null : linhas.FirstOrDefault(l => Equals(l[c], valor));
        if (registro is null) return "";
        var campos = aba.Colunas.Select((x, j) => (x, j)).Where(x => x.j != c && x.x.Tipo != "calculada")
            .Select(x => $"{x.x.Nome} = {(x.x.Tipo == "sequencia" ? Texto(registro[x.j]) : Formatar(registro[x.j], x.x.Tipo == "moeda"))}");
        return $" (em {aba.Nome}: {string.Join("; ", campos)})";
    }

    /// <summary>A coluna para onde uma referência aponta ("Produtos.Preço" → a coluna Preço da aba Produtos).</summary>
    private static ColunaPratica? Origem(ColunaPratica referencia, DadosPratica dados)
    {
        var partes = (referencia.Referencia ?? "").Split('.', 2);
        if (partes.Length != 2) return null;
        var aba = dados.Abas.FirstOrDefault(a => a.Aba.Nome.Equals(partes[0].Trim(), StringComparison.OrdinalIgnoreCase)).Aba;
        return aba?.Colunas.FirstOrDefault(c => c.Nome.Equals(partes[1].Trim(), StringComparison.OrdinalIgnoreCase));
    }

    private static string Texto(object? v) => v switch
    {
        null => "(vazio)",
        DateTime d => d.ToString("dd/MM/yyyy", Br),
        double d => d.ToString("0.##", Br),
        _ => Convert.ToString(v, Br) ?? "",
    };

    private static double? Numero(object? v) => v switch { int n => n, double d => d, _ => null };

    private static string Formatar(object? v, bool moeda) => v switch
    {
        double d when moeda => d.ToString("C2", Br),
        int n when moeda => ((double)n).ToString("C2", Br),
        double d => d.ToString("#,##0.##", Br),
        int n => n.ToString("#,##0", Br),
        _ => Texto(v),
    };

    /// <summary>A planilha (.xlsx) com as abas e as colunas não calculadas: dados crus, como chegariam de um sistema.</summary>
    public static byte[] Planilha(DadosPratica dados)
    {
        using var pasta = new XLWorkbook();
        foreach (var (aba, linhas) in dados.Abas)
        {
            var planilha = pasta.Worksheets.Add(NomeAba(aba.Nome, pasta));
            var colunas = aba.Colunas.Select((c, i) => (c, i)).Where(x => x.c.Tipo != "calculada").ToList();
            for (var j = 0; j < colunas.Count; j++)
            {
                planilha.Cell(1, j + 1).Value = colunas[j].c.Nome;
                planilha.Cell(1, j + 1).Style.Font.Bold = true;
            }
            for (var i = 0; i < linhas.Count; i++)
                for (var j = 0; j < colunas.Count; j++)
                {
                    var celula = planilha.Cell(i + 2, j + 1);
                    var (coluna, indice) = colunas[j];
                    switch (linhas[i][indice])
                    {
                        case int n: celula.Value = n; break;
                        case double d: celula.Value = d; break;
                        case DateTime d: celula.Value = d; celula.Style.DateFormat.Format = "dd/mm/yyyy"; break;
                        case string s: celula.Value = s; break;
                    }
                    if (coluna.Tipo == "moeda" || coluna.Tipo == "referencia" && Origem(coluna, dados) is { Tipo: "moeda" })
                        celula.Style.NumberFormat.Format = "\"R$\" #,##0.00";
                }
            planilha.Columns().AdjustToContents();
        }
        using var saida = new MemoryStream();
        pasta.SaveAs(saida);
        return saida.ToArray();
    }

    /// <summary>Nome de aba válido no Excel: até 31 caracteres, sem : \ / ? * [ ], e único na pasta.</summary>
    private static string NomeAba(string nome, XLWorkbook pasta)
    {
        var limpo = new string(nome.Where(ch => !":\\/?*[]".Contains(ch)).ToArray()).Trim();
        if (limpo.Length == 0) limpo = "Dados";
        if (limpo.Length > 31) limpo = limpo[..31];
        var final = limpo;
        for (var n = 2; pasta.Worksheets.Contains(final); n++) final = $"{limpo[..Math.Min(limpo.Length, 28)]} {n}";
        return final;
    }
}
