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
              { "bloco": -1, "texto": "Juros que trabalham para você", "estrangeiro": false },
              { "bloco": 0, "texto": "  ", "estrangeiro": false },
              { "bloco": 0, "texto": "Mil e oitocentos reais viraram dois mil e quatrocentos.", "estrangeiro": false },
              { "bloco": 9, "texto": "Hello!", "estrangeiro": true }
            ] }
            """).RootElement;

        var trechos = PromptLocutor.Ler(resposta, totalBlocos: 3);

        Assert.Equal(3, trechos.Count);
        Assert.Equal(new TrechoFalado(-1, "Juros que trabalham para você", false), trechos[0]);
        Assert.Equal(0, trechos[1].Bloco);
        Assert.Equal(new TrechoFalado(2, "Hello!", true), trechos[2]);   // bloco fora da aula fica no último
    }
}
