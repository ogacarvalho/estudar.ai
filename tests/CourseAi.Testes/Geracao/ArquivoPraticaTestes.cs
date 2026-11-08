using ClosedXML.Excel;
using CourseAi.Geracao.ArquivoPratica;

namespace CourseAi.Testes.Geracao;

public class ArquivoPraticaTestes
{
    private static readonly ArquivoPraticaRoteiro Vendas = new("Vendas_Marco", "Vendas de março", [
        new AbaPratica("Vendas", 200, [
            new ColunaPratica("Data", "data", ["2026-03-01", "2026-03-31"]),
            new ColunaPratica("Região", "lista", ["Norte", "Sul", "Leste", "Oeste"]),
            new ColunaPratica("Código", "referencia", ["Produtos.Código"]),
            new ColunaPratica("Quantidade", "inteiro", ["1", "20"]),
            new ColunaPratica("Preço unitário", "moeda", ["5", "79,90"]),
            new ColunaPratica("Total", "calculada", ["[Quantidade] * [Preço unitário]"]),
        ]),
        new AbaPratica("Produtos", 15, [
            new ColunaPratica("Código", "sequencia", ["1001"]),
            new ColunaPratica("Categoria", "lista", ["Papel", "Escrita"]),
        ]),
    ]);

    [Fact]
    public void Mesma_semente_gera_os_mesmos_dados()
    {
        var a = GeradorArquivoPratica.Fatos(Vendas, GeradorArquivoPratica.Gerar(Vendas, 42));
        var b = GeradorArquivoPratica.Fatos(Vendas, GeradorArquivoPratica.Gerar(Vendas, 42));
        Assert.Equal(a, b);
    }

    [Fact]
    public void Referencia_usa_valores_da_outra_aba_e_calculada_usa_a_linha()
    {
        var dados = GeradorArquivoPratica.Gerar(Vendas, 7);
        var (_, vendas) = dados.Abas.Single(x => x.Aba.Nome == "Vendas");
        var (_, produtos) = dados.Abas.Single(x => x.Aba.Nome == "Produtos");
        var codigos = produtos.Select(l => l[0]).ToHashSet();

        Assert.Equal(200, vendas.Count);
        Assert.All(vendas, l => Assert.Contains(l[2], codigos));
        Assert.All(vendas, l => Assert.Equal(Math.Round((int)l[3]! * (double)l[4]!, 2), (double)l[5]!, 2));
        // Datas em ordem, dentro do período.
        var datas = vendas.Select(l => (DateTime)l[0]!).ToList();
        Assert.Equal(datas.OrderBy(d => d), datas);
        Assert.All(datas, d => Assert.InRange(d, new DateTime(2026, 3, 1), new DateTime(2026, 3, 31)));
    }

    [Fact]
    public void Fatos_batem_com_os_dados()
    {
        var dados = GeradorArquivoPratica.Gerar(Vendas, 3);
        var fatos = GeradorArquivoPratica.Fatos(Vendas, dados);
        var (_, vendas) = dados.Abas.Single(x => x.Aba.Nome == "Vendas");
        var norte = vendas.Count(l => (string)l[1]! == "Norte");

        Assert.Contains(fatos, f => f.StartsWith("Aba Vendas: 200 linhas"));
        Assert.Contains(fatos, f => f.StartsWith("Linhas por Região (Vendas):") && f.Contains($"Norte {norte}"));
        var total = vendas.Sum(l => (double)l[5]!);
        Assert.Contains(fatos, f => f.StartsWith("Vendas.Total") && f.Contains(total.ToString("C2", System.Globalization.CultureInfo.GetCultureInfo("pt-BR"))));
        Assert.Contains(fatos, f => f.StartsWith("Soma de Total por Região:"));
    }

    [Fact]
    public void Planilha_tem_as_abas_e_nao_tem_a_coluna_calculada()
    {
        var bytes = GeradorArquivoPratica.Planilha(GeradorArquivoPratica.Gerar(Vendas, 1));
        using var pasta = new XLWorkbook(new MemoryStream(bytes));
        var vendas = pasta.Worksheet("Vendas");

        Assert.Equal(["Data", "Região", "Código", "Quantidade", "Preço unitário"],
            vendas.Row(1).CellsUsed().Select(c => c.GetString()));
        Assert.Equal(201, vendas.LastRowUsed()!.RowNumber());
        Assert.True(pasta.Worksheets.Contains("Produtos"));
    }

    [Fact]
    public void Parametros_sao_lidos_conforme_o_tipo()
    {
        var preco = new ColunaPratica("Preço", "moeda", ["5", "79,90"]);
        Assert.Equal(5, preco.Minimo);
        Assert.Equal(79.9, preco.Maximo);
        Assert.Null(preco.Valores);
        Assert.Equal(["A", "B"], new ColunaPratica("X", "lista", ["A", " ", "B"]).Valores);
        Assert.Equal("2026-03-31", new ColunaPratica("D", "data", ["2026-03-01", "2026-03-31"]).Fim);
    }

    [Fact]
    public void Limites_de_linhas_e_abas()
    {
        var grande = Vendas with { Abas = [new AbaPratica("Muitas", 100_000, [new ColunaPratica("N", "sequencia")])] };
        var (_, linhas) = GeradorArquivoPratica.Gerar(grande, 1).Abas.Single();
        Assert.Equal(GeradorArquivoPratica.MaxLinhas, linhas.Count);
    }
}

public class ExpressaoPraticaTestes
{
    private static readonly Dictionary<string, double> Linha = new() { ["Quantidade"] = 3, ["Preço unitário"] = 12.5 };

    [Theory]
    [InlineData("[Quantidade] * [Preço unitário]", 37.5)]
    [InlineData("([Quantidade] + 1) * 2", 8)]
    [InlineData("[Preço unitário] * 0.05", 0.625)]
    [InlineData("-[Quantidade] + 10 / 4", -0.5)]
    public void Calcula(string expressao, double esperado) =>
        Assert.Equal(esperado, ExpressaoPratica.Avaliar(expressao, Linha)!.Value, 6);

    [Theory]
    [InlineData("[Inexistente] * 2")]
    [InlineData("[Quantidade] *")]
    [InlineData("SOMA([Quantidade])")]
    [InlineData("(1 + 2")]
    public void Expressao_invalida_da_null(string expressao) => Assert.Null(ExpressaoPratica.Avaliar(expressao, Linha));
}

public class PromptArquivoPraticaTestes
{
    [Fact]
    public void Le_a_resposta_do_designer()
    {
        var resposta = System.Text.Json.JsonDocument.Parse("""
            { "nome": "Vendas_Marco", "descricao": "Vendas de março", "abas": [ { "nome": "Vendas", "linhas": 50, "colunas": [
              { "nome": "Região", "tipo": "lista", "parametros": ["Norte", "Sul"] },
              { "nome": "Preço unitário", "tipo": "moeda", "parametros": ["5", "80"] } ] } ] }
            """).RootElement;
        var base_ = PromptArquivoPratica.Ler(resposta);

        Assert.Equal("Vendas_Marco", base_.Nome);
        Assert.Equal(["Norte", "Sul"], base_.Abas[0].Colunas[0].Valores);
        Assert.Equal(80, base_.Abas[0].Colunas[1].Maximo);
    }
}

public class CadastroPraticaTestes
{
    [Fact]
    public void Lista_com_um_valor_por_linha_vira_cadastro_alinhado()
    {
        var arquivo = new ArquivoPraticaRoteiro("Base", "", [new AbaPratica("Produtos", 3, [
            new ColunaPratica("Produto", "lista", ["Cadeira", "Mesa", "Monitor"]),
            new ColunaPratica("Categoria", "lista", ["Mobiliário", "Mobiliário", "Informática"]),
        ])]);
        var (_, linhas) = GeradorArquivoPratica.Gerar(arquivo, 9).Abas.Single();
        Assert.Equal([("Cadeira", "Mobiliário"), ("Mesa", "Mobiliário"), ("Monitor", "Informática")],
            linhas.Select(l => ((string)l[0]!, (string)l[1]!)));
    }

    [Fact]
    public void Derivados_dos_parametros_nao_vao_para_o_json()
    {
        var json = CourseAi.Geracao.JsonIa.Escrever(new ColunaPratica("Preço", "moeda", ["5", "80"]));
        Assert.DoesNotContain("minimo", json);
        Assert.Contains("parametros", json);
    }
}
