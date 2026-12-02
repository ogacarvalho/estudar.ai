using System.Text.Json;
using CourseAi.Geracao.Aula;
using CourseAi.Geracao.Blocos;

namespace CourseAi.Testes.Geracao;

public class BlocosInterativosTestes
{
    [Fact]
    public void Todo_bloco_do_catalogo_tem_schema_e_descricao_para_o_roteiro()
    {
        foreach (var tipo in CatalogoBlocos.Todos)
        {
            Assert.True(CatalogoBlocos.Descricoes.ContainsKey(tipo), $"sem descrição: {tipo}");
            Assert.Contains(tipo, PromptAula.TiposComSchema);
        }
    }

    [Fact]
    public void Schema_da_aula_com_calculadora_e_modelo_e_json_valido()
    {
        var schema = PromptAula.Schema(["texto", "calculadora", "modelo"], []);
        var variantes = schema.GetProperty("properties").GetProperty("blocos").GetProperty("items").GetProperty("anyOf");
        Assert.Equal(3, variantes.GetArrayLength());
    }

    [Fact]
    public void Calculadora_e_modelo_sao_narrados_sem_ler_os_numeros()
    {
        var conteudo = JsonDocument.Parse("""
            { "blocos": [
              { "tipo": "calculadora", "titulo": "Quanto rende", "variaveis": [], "resultados": [], "explicacao": "Mude o **aporte**." },
              { "tipo": "modelo", "titulo": "Planilha do mês", "descricao": "Anote seus gastos.", "formato": "planilha", "colunas": ["a"], "linhas": [["1"]], "texto": null }
            ] }
            """).RootElement;
        Assert.Equal(
            ["T", "Calculadora na tela: Quanto rende. Mude o aporte.", "Modelo para baixar: Planilha do mês. Anote seus gastos."],
            Narracao.Trechos("T", conteudo));
    }
}
