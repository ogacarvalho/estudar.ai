using CourseAi.Geracao.Blocos;
using CourseAi.Geracao.Generos;

namespace CourseAi.Testes.Generos;

public class LeitorGenerosTestes
{
    private static string PastaGeneros => Path.Combine(AppContext.BaseDirectory, "generos");

    [Fact]
    public void Templates_reais_sao_20_e_todos_validos()
    {
        var templates = LeitorGeneros.LerPasta(PastaGeneros);

        Assert.Equal(20, templates.Count);
        Assert.Contains(templates, t => t.Slug == "geral");
        Assert.All(templates, t =>
        {
            Assert.All(CatalogoBlocos.Base, b => Assert.Contains(b, t.BlocosPermitidos));
            Assert.All(t.BlocosPermitidos, b => Assert.Contains(b, CatalogoBlocos.Todos));
            Assert.False(string.IsNullOrWhiteSpace(t.OrientacoesRoteiro));
            Assert.False(string.IsNullOrWhiteSpace(t.OrientacoesRedator));
            Assert.False(string.IsNullOrWhiteSpace(t.Evitar));
            Assert.Equal(64, t.HashConteudo.Length);
        });
    }

    [Fact]
    public void Le_front_matter_e_secoes()
    {
        var t = LeitorGeneros.Ler(Template(extras: "[codigo, exercicio]"), "teste.md");

        Assert.Equal("teste", t.Slug);
        Assert.Equal("Teste", t.Nome);
        Assert.Equal("Descrição em duas linhas.", t.Descricao);
        Assert.Contains("codigo", t.BlocosPermitidos);
        Assert.Contains("texto", t.BlocosPermitidos);
        Assert.Equal("- roteiro", t.OrientacoesRoteiro);
        Assert.Equal("- redator", t.OrientacoesRedator);
        Assert.Equal("- evitar", t.Evitar);
    }

    [Fact]
    public void Rejeita_bloco_desconhecido()
    {
        var erro = Assert.Throws<FormatException>(() => LeitorGeneros.Ler(Template(extras: "[video]"), "teste.md"));
        Assert.Contains("video", erro.Message);
    }

    [Fact]
    public void Rejeita_secao_ausente()
    {
        var semEvitar = Template(extras: "[]").Replace("## Evitar\n- evitar\n", "");
        var erro = Assert.Throws<FormatException>(() => LeitorGeneros.Ler(semEvitar, "teste.md"));
        Assert.Contains("Evitar", erro.Message);
    }

    [Fact]
    public void Hash_muda_quando_conteudo_muda()
    {
        var a = LeitorGeneros.Ler(Template(extras: "[]"), "a.md");
        var b = LeitorGeneros.Ler(Template(extras: "[codigo]"), "b.md");
        Assert.NotEqual(a.HashConteudo, b.HashConteudo);
    }

    private static string Template(string extras) => $"""
        ---
        slug: teste
        nome: Teste
        descricao: >
          Descrição em
          duas linhas.
        blocos_extras: {extras}
        estilo_imagem: estilo
        ---

        ## Orientações para o roteiro
        - roteiro

        ## Orientações para o redator
        - redator

        ## Evitar
        - evitar

        """.Replace("\r\n", "\n");
}
