using System.Text.Json;
using CourseAi.Geracao.Diagnostico;
using CourseAi.Geracao.Roteiro;

namespace CourseAi.Testes.Geracao;

public class DiagnosticoTestes
{
    private static AulaRoteiro Plano(string midia = "nenhuma", params string[] blocos) =>
        new("Aula", "Obj", [], [.. blocos], [], new MidiaRoteiro(midia, ""), "notas", 10);

    private static JsonElement Conteudo(string blocos) => JsonDocument.Parse($$"""{ "blocos": [{{blocos}}] }""").RootElement;

    [Fact]
    public void Conta_so_texto_lido_pelo_aluno()
    {
        var c = Conteudo("""
            { "tipo": "texto", "markdown": "Um **dois** três." },
            { "tipo": "codigo", "linguagem": "python", "codigo": "print('não conta')", "explicacao": "quatro cinco" },
            { "tipo": "imagem", "prompt": "ignored prompt words", "estilo": "foto", "alt": "seis", "legenda": "sete", "arquivo_id": null }
            """);
        Assert.Equal(7, DiagnosticoGeracao.ContarPalavras(c));
    }

    [Fact]
    public void Aponta_resumo_fora_do_fim_blocos_ausentes_e_midia_faltando()
    {
        var c = Conteudo("""
            { "tipo": "texto", "markdown": "curto" },
            { "tipo": "resumo", "pontos": ["a"] },
            { "tipo": "exercicio", "enunciado": "x", "modalidade": "aberto", "alternativas": null, "resposta": "y", "explicacao": "z" }
            """);
        var d = DiagnosticoGeracao.Aula(Plano("diagrama", "texto", "passo_a_passo"), c, blocosNaResposta: 4);

        Assert.Contains(d.Avisos, a => a.Texto.Contains("Não termina com o resumo"));
        Assert.Contains(d.Avisos, a => a.Texto.Contains("passo_a_passo"));
        Assert.Contains(d.Avisos, a => a.Texto.Contains("pediu 1 diagrama"));
        Assert.Contains(d.Avisos, a => a.Texto.Contains("descartados"));
        Assert.Contains(d.Avisos, a => a.Texto.Contains("abaixo da meta"));
        Assert.Equal(1, d.Blocos["resumo"]);
    }

    [Fact]
    public void Roteiro_aponta_poucas_aulas_e_aulas_cortadas()
    {
        RoteiroCurso R(int modulos, int aulas) => new("T", "D", "P", [], [], new CapaRoteiro("p", "a"),
            Enumerable.Range(0, modulos).Select(m => new ModuloRoteiro($"M{m}", "O",
                Enumerable.Range(0, aulas).Select(a => Plano() with { Titulo = $"A{m}.{a}" }).ToList())).ToList());

        var pequeno = DiagnosticoGeracao.Roteiro(R(1, 2), null, ["texto"]);
        Assert.Contains(pequeno.Avisos, a => a.Texto.Contains("2 aulas: fora da regra"));
        Assert.DoesNotContain(DiagnosticoGeracao.Roteiro(R(1, 4), null, ["texto"]).Avisos, a => a.Texto.Contains("fora da regra"));

        var bruto = R(4, 7);
        var d = DiagnosticoGeracao.Roteiro(LimitesRoteiro.Aplicar(bruto), bruto, ["texto"]);
        Assert.Contains(d.Avisos, a => a.Texto.Contains("cortadas"));
        Assert.Contains(d.Avisos, a => a.Texto.Contains("com 7 aulas"));
    }
}
