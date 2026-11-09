using System.Text.Json;
using CourseAi.Geracao.Audio;

namespace CourseAi.Testes.Geracao;

public class LocutorTestes
{
    [Fact]
    public void Le_os_trechos_na_ordem_e_ignora_os_vazios()
    {
        var resposta = JsonDocument.Parse("""
            { "trechos": [
              { "bloco": -1, "texto": "Juros que trabalham para você" },
              { "bloco": 0, "texto": "  " },
              { "bloco": 0, "texto": "Mil e oitocentos reais viraram dois mil e quatrocentos." },
              { "bloco": 9, "texto": "Hello!" }
            ] }
            """).RootElement;

        var trechos = PromptLocutor.Ler(resposta, totalBlocos: 3);

        Assert.Equal(3, trechos.Count);
        Assert.Equal(new TrechoFalado(-1, "Juros que trabalham para você"), trechos[0]);
        Assert.Equal(0, trechos[1].Bloco);
        Assert.Equal(new TrechoFalado(2, "Hello!"), trechos[2]);   // bloco fora da aula fica no último
    }

    [Fact]
    public void Cada_bloco_chega_com_o_proprio_indice_escrito()
    {
        var blocos = JsonDocument.Parse("""
            [ { "tipo": "imagem", "legenda": "" }, { "tipo": "texto", "markdown": "Ju é café" }, { "tipo": "dica", "texto": "Anote" } ]
            """).RootElement;

        var numerados = JsonDocument.Parse(PromptLocutor.BlocosNumerados(blocos)).RootElement;

        Assert.Equal([0, 1, 2], numerados.EnumerateArray().Select(b => b.GetProperty("bloco").GetInt32()));
        Assert.Equal("Ju é café", numerados[1].GetProperty("markdown").GetString());
        Assert.Contains("Ju é café", PromptLocutor.BlocosNumerados(blocos));   // acentos legíveis para o modelo
    }
}
