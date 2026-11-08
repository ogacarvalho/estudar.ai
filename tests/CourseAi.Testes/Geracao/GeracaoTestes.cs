using System.Text.Json;
using CourseAi.Fila.Handlers;
using CourseAi.Geracao;
using CourseAi.Geracao.Aula;
using CourseAi.Geracao.Blocos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using CourseAi.Geracao.Roteiro;
using Microsoft.Extensions.Options;

namespace CourseAi.Testes.Geracao;

public class LimitesRoteiroTestes
{
    private static AulaRoteiro Aula(string midia = "nenhuma", int minutos = 10) =>
        new("Aula", "Obj", [], [], [], new MidiaRoteiro(midia, ""), "", minutos);

    private static RoteiroCurso Roteiro(int modulos, int aulasPorModulo, string midia = "nenhuma") =>
        new("T", "D", "P", [], [], new CapaRoteiro("p", "a"),
            Enumerable.Range(0, modulos).Select(_ => new ModuloRoteiro("M", "O",
                Enumerable.Range(0, aulasPorModulo).Select(_ => Aula(midia)).ToList())).ToList());

    [Fact]
    public void Corta_modulos_e_aulas_excedentes()
    {
        // 10 módulos × 7 aulas: corta para 6 aulas por módulo; o teto de 20 aulas encerra no 4º módulo (6+6+6+2).
        var r = LimitesRoteiro.Aplicar(Roteiro(modulos: 10, aulasPorModulo: 7));
        Assert.Equal(4, r.Modulos.Count);
        Assert.Equal([6, 6, 6, 2], r.Modulos.Select(m => m.Aulas.Count));
        Assert.Equal(LimitesRoteiro.MaxAulas, r.Modulos.Sum(m => m.Aulas.Count));

        var poucasAulas = LimitesRoteiro.Aplicar(Roteiro(modulos: 10, aulasPorModulo: 2));
        Assert.Equal(LimitesRoteiro.MaxModulos, poucasAulas.Modulos.Count);
    }

    private static AulaRoteiro AulaComVisuais(params string[] tipos) =>
        new("Aula", "Obj", [], [], [], null, "", 10, Visuais: tipos.Select(t => new MidiaRoteiro(t, "")).ToList());

    private static int Contar(RoteiroCurso r, string tipo) =>
        r.Modulos.SelectMany(m => m.Aulas).Sum(a => a.VisuaisPlanejados.Count(v => v.Tipo == tipo));

    [Fact]
    public void Imagens_alem_do_limite_do_curso_viram_diagrama()
    {
        // Roteiro antigo (uma mídia por aula): 16 aulas com imagem → 12 imagens e 4 diagramas.
        var r = LimitesRoteiro.Aplicar(Roteiro(modulos: 4, aulasPorModulo: 4, midia: "imagem"));
        Assert.Equal(LimitesRoteiro.MaxImagens, Contar(r, "imagem"));
        Assert.Equal(16 - LimitesRoteiro.MaxImagens, Contar(r, "diagrama"));
    }

    [Fact]
    public void Cada_aula_tem_no_maximo_duas_imagens_e_tres_visuais()
    {
        var roteiro = new RoteiroCurso("T", "D", "P", [], [], new CapaRoteiro("p", "a"),
            [new ModuloRoteiro("M", "O", [AulaComVisuais("imagem", "imagem", "imagem", "diagrama")])]);
        var aula = LimitesRoteiro.Aplicar(roteiro).Modulos[0].Aulas[0];
        Assert.Equal(["imagem", "imagem", "diagrama"], aula.VisuaisPlanejados.Select(v => v.Tipo));
    }

    [Fact]
    public void Roteiro_antigo_sem_midia_visual_fica_sem_visuais()
    {
        var r = LimitesRoteiro.Aplicar(Roteiro(modulos: 1, aulasPorModulo: 3));
        Assert.All(r.Modulos[0].Aulas, a => Assert.Empty(a.VisuaisPlanejados));
    }

    [Fact]
    public void Roteiro_vazio_e_rejeitado()
    {
        Assert.Throws<InvalidOperationException>(() => LimitesRoteiro.Aplicar(Roteiro(0, 0)));
    }
}

public class SchemaAulaTestes
{
    [Fact]
    public void Todo_bloco_do_catalogo_tem_schema()
    {
        Assert.Equal(CatalogoBlocos.Todos.OrderBy(x => x), PromptAula.TiposComSchema.OrderBy(x => x));
    }

    [Fact]
    public void Schema_contem_so_os_blocos_permitidos()
    {
        var schema = PromptAula.Schema(["texto", "resumo", "codigo"], []);
        var variantes = schema.GetProperty("properties").GetProperty("blocos").GetProperty("items").GetProperty("anyOf")
            .EnumerateArray()
            .Select(v => v.GetProperty("properties").GetProperty("tipo").GetProperty("enum")[0].GetString())
            .ToList();
        // O resumo não é bloco do corpo: é uma parte fixa da resposta.
        Assert.Equal(["texto", "codigo"], variantes);
    }

    [Fact]
    public void Revisor_devolve_o_mesmo_formato_mais_as_alteracoes()
    {
        var schema = PromptAula.Schema(["texto"], [], revisao: true);
        Assert.Contains("alteracoes", schema.GetProperty("required").EnumerateArray().Select(e => e.GetString()));
        Assert.True(schema.GetProperty("properties").TryGetProperty("pratica", out _));
    }

    [Fact]
    public void Resposta_da_aula_tem_abertura_corpo_e_resumo_obrigatorios()
    {
        var schema = PromptAula.Schema(["texto"], []);
        Assert.Equal(["abertura", "blocos", "pratica", "resumo"], schema.GetProperty("required").EnumerateArray().Select(e => e.GetString()));
        Assert.Equal(["pontos", "gancho"],
            schema.GetProperty("properties").GetProperty("resumo").GetProperty("required").EnumerateArray().Select(e => e.GetString()));
    }

    [Fact]
    public void Schema_com_todos_os_blocos_e_json_valido_e_estrito()
    {
        var schema = PromptAula.Schema(CatalogoBlocos.Todos, [new MidiaRoteiro("imagem", "x"), new MidiaRoteiro("diagrama", "y")]);
        foreach (var variante in schema.GetProperty("properties").GetProperty("blocos").GetProperty("items").GetProperty("anyOf").EnumerateArray())
        {
            Assert.False(variante.GetProperty("additionalProperties").GetBoolean());
            var propriedades = variante.GetProperty("properties").EnumerateObject().Select(p => p.Name).OrderBy(x => x);
            var obrigatorias = variante.GetProperty("required").EnumerateArray().Select(e => e.GetString()!).OrderBy(x => x);
            Assert.Equal(propriedades, obrigatorias);   // toda propriedade é obrigatória (opcionais aceitam null)
        }
    }

    private static AulaRoteiro Plano(string midia, params string[] planejados) =>
        new("Aula", "Obj", [], planejados.ToList(), [], new MidiaRoteiro(midia, ""), "", 10);

    [Fact]
    public void Visuais_planejados_sao_partes_obrigatorias_do_schema_e_nao_blocos_livres()
    {
        var visuais = new List<MidiaRoteiro> { new("imagem", "a cena"), new("diagrama", "o fluxo") };
        var schema = PromptAula.Schema(["texto", "imagem", "diagrama"], visuais);
        var obrigatorias = schema.GetProperty("required").EnumerateArray().Select(e => e.GetString()).ToList();
        Assert.Contains("visual_1", obrigatorias);
        Assert.Contains("visual_2", obrigatorias);
        var props = schema.GetProperty("properties");
        Assert.True(props.GetProperty("visual_1").GetProperty("properties").TryGetProperty("prompt", out _));
        Assert.True(props.GetProperty("visual_2").GetProperty("properties").TryGetProperty("mermaid", out _));
        // O corpo não oferece imagem nem diagrama soltos: só "texto".
        Assert.Equal(1, props.GetProperty("blocos").GetProperty("items").GetProperty("anyOf").GetArrayLength());
    }

    [Fact]
    public void Imagem_de_abertura_planejada_e_obrigatoria_e_abre_a_aula()
    {
        var schema = PromptAula.Schema(["texto"], [], imagemAbertura: "Mariana na janela com o pote de geleia");
        Assert.Contains("imagem_abertura", schema.GetProperty("required").EnumerateArray().Select(e => e.GetString()));
        Assert.DoesNotContain("imagem_abertura", PromptAula.Schema(["texto"], []).GetProperty("required").EnumerateArray().Select(e => e.GetString()));

        var json = JsonDocument.Parse("""
            { "imagem_abertura": { "prompt": "wide shot", "alt": "Mariana na janela" },
              "abertura": { "markdown": "Abre" }, "blocos": [], "pratica": [], "resumo": { "pontos": [], "gancho": "g" } }
            """).RootElement;
        var primeiro = JsonDocument.Parse(GerarAulaHandler.FiltrarBlocos(json, ["texto"])).RootElement.GetProperty("blocos")[0];
        Assert.Equal("imagem", primeiro.GetProperty("tipo").GetString());
        Assert.Equal("abertura", primeiro.GetProperty("papel").GetString());
    }

    [Fact]
    public void Visuais_entram_no_corpo_depois_do_bloco_indicado()
    {
        var json = JsonDocument.Parse("""
            {
              "abertura": { "markdown": "Abre" },
              "blocos": [ { "tipo": "texto", "markdown": "A" }, { "tipo": "texto", "markdown": "B" } ],
              "visual_1": { "apos_bloco": 0, "prompt": "p", "estilo": "foto", "alt": "a", "legenda": "l" },
              "visual_2": { "apos_bloco": -1, "mermaid": "flowchart LR\n a-->b", "legenda": "d" },
              "visual_3": { "apos_bloco": 99, "prompt": "q", "estilo": "foto", "alt": "a", "legenda": "fim" },
              "pratica": [],
              "resumo": { "pontos": ["x"], "gancho": "g" }
            }
            """).RootElement;
        var blocos = JsonDocument.Parse(GerarAulaHandler.FiltrarBlocos(json, ["texto"])).RootElement.GetProperty("blocos")
            .EnumerateArray().Select(b => b.GetProperty("tipo").GetString() + ":" +
                (b.TryGetProperty("markdown", out var m) ? m.GetString() : b.TryGetProperty("legenda", out var l) ? l.GetString() : ""))
            .ToList();
        Assert.Equal(["texto:Abre", "diagrama:d", "texto:A", "imagem:l", "texto:B", "imagem:fim", "resumo:"], blocos);
    }

    [Fact]
    public void Aula_pede_so_os_blocos_planejados_mais_os_essenciais()
    {
        var blocos = PromptAula.BlocosDaAula(Plano("diagrama", "passo_a_passo", "exercicio"), CatalogoBlocos.Todos);
        // "exercicio" virou a parte fixa "pratica" e o diagrama, um visual com campo próprio: nenhum entra no corpo.
        Assert.Equal(["texto", "dica", "alerta", "passo_a_passo"], blocos);
    }

    [Fact]
    public void Blocos_da_aula_respeitam_o_genero_e_o_teto()
    {
        // O plano pede "codigo", mas o gênero não permite: fica de fora.
        var semCodigo = PromptAula.BlocosDaAula(Plano("nenhuma", "codigo", "tabela"), CatalogoBlocos.Base);
        Assert.DoesNotContain("codigo", semCodigo);
        Assert.Contains("tabela", semCodigo);

        // Mesmo pedindo tudo, o schema nunca passa do teto (a API recusa schemas grandes demais).
        var tudo = PromptAula.BlocosDaAula(Plano("imagem", CatalogoBlocos.Todos.ToArray()), CatalogoBlocos.Todos);
        Assert.Equal(PromptAula.MaxTiposPorAula, tudo.Count);
        Assert.DoesNotContain("imagem", tudo);
    }

    [Fact]
    public void Filtro_descarta_blocos_nao_permitidos()
    {
        var json = JsonDocument.Parse("""
            { "blocos": [ { "tipo": "texto", "markdown": "a" }, { "tipo": "codigo", "codigo": "x" }, { "tipo": "resumo", "pontos": [] } ] }
            """).RootElement;
        var resultado = JsonDocument.Parse(GerarAulaHandler.FiltrarBlocos(json, ["texto", "resumo"])).RootElement;
        Assert.Equal(["texto", "resumo"], resultado.GetProperty("blocos").EnumerateArray().Select(b => b.GetProperty("tipo").GetString()));
    }

    [Fact]
    public void Conteudo_salvo_vai_da_abertura_ao_resumo()
    {
        var json = JsonDocument.Parse("""
            {
              "abertura": { "markdown": "Abre." },
              "blocos": [ { "tipo": "dica", "texto": "x" }, { "tipo": "video" } ],
              "pratica": [ { "enunciado": "q", "modalidade": "aberto", "alternativas": null, "resposta": "r", "explicacao": "e", "retoma": null } ],
              "resumo": { "pontos": ["a"], "gancho": "Na próxima..." }
            }
            """).RootElement;
        var blocos = JsonDocument.Parse(GerarAulaHandler.FiltrarBlocos(json, ["dica"])).RootElement.GetProperty("blocos");
        Assert.Equal(["texto", "dica", "exercicio", "resumo"], blocos.EnumerateArray().Select(b => b.GetProperty("tipo").GetString()));
        Assert.Equal("Na próxima...", blocos[3].GetProperty("gancho").GetString());
    }

    [Fact]
    public void Filtro_falha_sem_nenhum_bloco_valido()
    {
        var json = JsonDocument.Parse("""{ "blocos": [ { "tipo": "video" } ] }""").RootElement;
        Assert.Throws<ErroIaException>(() => GerarAulaHandler.FiltrarBlocos(json, ["texto"]));
    }
}

public class OrcamentoTestes
{
    [Fact]
    public void Calcula_custo_com_cache()
    {
        var opcoes = Options.Create(new OpcoesIa
        {
            Precos = { ["m"] = new PrecoModelo { Entrada = 4m, Saida = 20m, CacheLeitura = 0.4m } },
        });
        var servico = new ServicoOrcamento(null!, opcoes);
        var custo = servico.CalcularCusto(new RespostaIa
        {
            Json = default, Modelo = "m",
            TokensEntrada = 1_000_000, TokensSaida = 100_000, TokensCacheLeitura = 1_000_000, TokensCacheEscrita = 200_000,
        });
        // 4 + 2 + 0,4 + (0,2 × 5) = 7,4
        Assert.Equal(7.4m, custo);
    }

    [Fact]
    public void Modelo_sem_preco_custa_zero()
    {
        var servico = new ServicoOrcamento(null!, Options.Create(new OpcoesIa()));
        Assert.Equal(0m, servico.CalcularCusto(new RespostaIa { Json = default, Modelo = "simulado:x", TokensSaida = 999 }));
    }
}

public class ClienteSimuladoTestes
{
    private readonly ClienteIaSimulado cliente = new() { Atraso = TimeSpan.Zero };

    [Fact]
    public async Task Roteiro_simulado_desserializa_e_respeita_limites()
    {
        var resposta = await cliente.GerarJson(Chamada(Etapas.Roteiro, new() { ["titulo"] = "Pão caseiro" }), default);
        var roteiro = LimitesRoteiro.Aplicar(JsonIa.Ler<RoteiroCurso>(resposta.Json));
        Assert.Equal(4, roteiro.Modulos.Count);
        Assert.All(roteiro.Modulos, m => Assert.Equal(3, m.Aulas.Count));
    }

    [Fact]
    public async Task Aula_simulada_so_usa_blocos_permitidos()
    {
        var permitidos = CatalogoBlocos.Base.ToHashSet();
        var resposta = await cliente.GerarJson(Chamada(Etapas.Aula, new() { ["titulo"] = "A", ["blocos"] = string.Join(',', permitidos) }), default);
        var tipos = resposta.Json.GetProperty("blocos").EnumerateArray().Select(b => b.GetProperty("tipo").GetString()!);
        Assert.All(tipos, t => Assert.Contains(t, permitidos));
    }

    private static ChamadaIa Chamada(string etapa, Dictionary<string, string> metadados) => new()
    {
        Etapa = etapa, Modelo = "m", System = [], Mensagem = "", Schema = default, Metadados = metadados,
    };
}

public class MissaoFinalTestes
{
    private static AulaRoteiro Aula(string titulo) => new(titulo, "Obj", [], [], [], new MidiaRoteiro("nenhuma", ""), "", 10);

    [Fact]
    public void Missao_final_vira_a_ultima_aula_e_conta_no_limite()
    {
        var roteiro = new RoteiroCurso("T", "D", "P", [], [], new CapaRoteiro("p", "a"),
            [new ModuloRoteiro("M1", "O", [Aula("a1"), Aula("a2")])], MissaoFinal: Aula("Missão"));
        var r = LimitesRoteiro.Aplicar(roteiro);
        Assert.Equal("Missão", r.Modulos[^1].Aulas[^1].Titulo);
        Assert.Null(r.MissaoFinal);

        // 4 módulos × 6 aulas = 24: com a missão, o total fica no teto de 20.
        var grande = roteiro with { Modulos = Enumerable.Range(0, 4).Select(i => new ModuloRoteiro($"M{i}", "O",
            Enumerable.Range(0, 6).Select(j => Aula($"a{i}{j}")).ToList())).ToList() };
        var g = LimitesRoteiro.Aplicar(grande);
        Assert.Equal(LimitesRoteiro.MaxAulas, g.Modulos.Sum(m => m.Aulas.Count));
        Assert.Equal("Missão", g.Modulos[^1].Aulas[^1].Titulo);
    }
}
