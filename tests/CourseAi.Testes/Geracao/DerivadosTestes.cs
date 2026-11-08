using System.Text;
using System.Text.Json;
using CourseAi.Features.Cursos;
using CourseAi.Geracao.Blocos;
using CourseAi.Infra.Imagem;
using CourseAi.Infra.Pdf;
using Microsoft.Extensions.Options;

namespace CourseAi.Testes.Geracao;

public class NarracaoTestes
{
    private static IReadOnlyList<string> Narrar(string blocosJson) =>
        Narracao.Trechos("Título", JsonDocument.Parse($$"""{ "blocos": {{blocosJson}} }""").RootElement);

    [Fact]
    public void Comeca_pelo_titulo_e_limpa_markdown()
    {
        var trechos = Narrar("""[ { "tipo": "texto", "markdown": "Um **pão** com `fermento` e [link](http://x)" } ]""");
        Assert.Equal(["Título", "Um pão com fermento e link"], trechos);
    }

    [Fact]
    public void Codigo_e_tabela_nao_sao_lidos_por_extenso()
    {
        var trechos = Narrar("""
            [ { "tipo": "codigo", "linguagem": "py", "codigo": "print(1)", "explicacao": "Imprime um." },
              { "tipo": "tabela", "titulo": "Preços", "colunas": ["a"], "linhas": [["1"]] } ]
            """);
        Assert.Equal(["Título", "Imprime um. O código está na tela.", "Tabela na tela: Preços."], trechos);
    }

    [Fact]
    public void Exercicio_nao_entrega_a_resposta()
    {
        var trechos = Narrar("""[ { "tipo": "exercicio", "enunciado": "Quanto é 2+2?", "resposta": "4", "explicacao": "x" } ]""");
        Assert.DoesNotContain(trechos, t => t.Contains('4'));
    }

    [Fact]
    public void Passos_sao_numerados()
    {
        var trechos = Narrar("""[ { "tipo": "passo_a_passo", "titulo": null, "passos": [ { "titulo": "Misture", "descricao": "Tudo.", "dica": null } ] } ]""");
        Assert.Equal("Passo 1: Misture. Tudo.", trechos[1]);
    }
}

public class AcoesDerivadosTestes
{
    /// <summary>Por padrão, o admin age sobre um curso da plataforma (onde é gestor).</summary>
    private static IReadOnlyList<string> Acoes(
        bool dono = false, bool admin = false, bool outros = false, string status = StatusCurso.Completo, bool? plataforma = null) =>
        PermissoesCurso.Calcular(new ContextoCurso(dono, admin, Inscrito: true, outros, status, "privado", plataforma ?? admin));

    [Fact]
    public void Pdf_e_audiolivro_so_para_dono_ou_admin_com_curso_completo()
    {
        Assert.Contains(CourseAi.Features.Cursos.Acoes.BaixarPdf, Acoes(dono: true));
        Assert.DoesNotContain(CourseAi.Features.Cursos.Acoes.BaixarPdf, Acoes(dono: true, status: StatusCurso.Pronto));
        Assert.DoesNotContain(CourseAi.Features.Cursos.Acoes.BaixarPdf,
            PermissoesCurso.Calcular(new ContextoCurso(false, false, true, false, StatusCurso.Completo, "publico")));
    }

    [Fact]
    public void Regerar_so_admin_e_sem_outros_inscritos()
    {
        Assert.Contains(CourseAi.Features.Cursos.Acoes.RegerarRoteiro, Acoes(admin: true));
        Assert.Contains(CourseAi.Features.Cursos.Acoes.RegerarConteudo, Acoes(admin: true));
        Assert.DoesNotContain(CourseAi.Features.Cursos.Acoes.RegerarRoteiro, Acoes(admin: true, outros: true));
        Assert.DoesNotContain(CourseAi.Features.Cursos.Acoes.RegerarRoteiro, Acoes(dono: true));
        // Curso de um assinante: o admin não re-gera nem gera derivados (mudaria o curso e o orçamento do dono).
        Assert.DoesNotContain(CourseAi.Features.Cursos.Acoes.RegerarRoteiro, Acoes(admin: true, plataforma: false));
        Assert.DoesNotContain(CourseAi.Features.Cursos.Acoes.BaixarPdf, Acoes(admin: true, plataforma: false));
    }

    [Fact]
    public void Curso_que_falhou_pode_ter_roteiro_regerado_mas_nao_conteudo()
    {
        var acoes = Acoes(admin: true, status: StatusCurso.Falhou);
        Assert.Contains(CourseAi.Features.Cursos.Acoes.RegerarRoteiro, acoes);
        Assert.DoesNotContain(CourseAi.Features.Cursos.Acoes.RegerarConteudo, acoes);
    }
}

public class TextoPdfTestes
{
    [Theory]
    [InlineData("☐  Mãos lavadas", "Mãos lavadas")]                     // o caso que derrubou o PDF
    [InlineData("Pronto! 🎉🍞", "Pronto!")]                              // emojis
    [InlineData("Massa → forno", "Massa -> forno")]                      // setas viram texto
    [InlineData("Asse a 180 °C © CourseAI", "Asse a 180 °C © CourseAI")] // símbolos latinos que a fonte tem
    [InlineData("👩‍🍳 Chef", "Chef")]                                      // emoji composto (ZWJ)
    [InlineData("Ação, pão, coração — “aspas” e…", "Ação, pão, coração — “aspas” e…")]
    public void Limpa_so_o_que_a_fonte_nao_tem(string entrada, string esperado)
    {
        Assert.Equal(esperado, TextoPdf.Limpar(entrada));
    }
}

public class GeradoresTestes
{
    [Fact]
    public void Certificado_com_emoji_no_titulo_nao_falha()
    {
        var gerador = new GeradorPdfCertificado(Options.Create(new OpcoesAplicacao()));
        var pdf = gerador.Gerar(new DadosCertificado("Maria da Silva", "Pão de queijo 🧀 ☐ → forno", 2m, ["Fundamentos ✓"], DateTime.UtcNow, "CAI-ABCD-2345"));
        Assert.Equal("%PDF", Encoding.ASCII.GetString(pdf, 0, 4));
    }

    [Fact]
    public void Certificado_gera_pdf_valido()
    {
        var gerador = new GeradorPdfCertificado(Options.Create(new OpcoesAplicacao()));
        var pdf = gerador.Gerar(new DadosCertificado("Maria da Silva", "Pão caseiro", 6.5m, ["Fundamentos", "Prática"], DateTime.UtcNow, "CAI-ABCD-2345"));
        Assert.Equal("%PDF", Encoding.ASCII.GetString(pdf, 0, 4));
    }

    [Fact]
    public async Task Imagem_simulada_e_svg_e_varia_com_o_prompt()
    {
        var gerador = new GeradorImagemSimulado();
        var a = await gerador.Gerar("pão rústico", paisagem: true, default);
        var b = await gerador.Gerar("bolo de cenoura", paisagem: false, default);
        Assert.Equal("image/svg+xml", a.Mime);
        Assert.Equal(0m, a.Custo);
        Assert.Contains("width=\"1536\"", Encoding.UTF8.GetString(a.Bytes));
        Assert.NotEqual(Encoding.UTF8.GetString(a.Bytes), Encoding.UTF8.GetString(b.Bytes));
    }
}
