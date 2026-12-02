using System.Text.Json;

namespace CourseAi.Geracao.Ia;

/// <summary>
/// Cliente sem custo para desenvolvimento e testes: devolve JSON de exemplo no formato de cada etapa.
/// Todo conteúdo gerado aqui é marcado como simulado.
/// </summary>
public sealed class ClienteIaSimulado : IClienteIa
{
    public string Nome => "simulado";

    /// <summary>Atraso artificial para simular a latência da IA (0 nos testes).</summary>
    public TimeSpan Atraso { get; init; } = TimeSpan.FromMilliseconds(800);

    public async Task<RespostaIa> GerarJson(ChamadaIa chamada, CancellationToken ct)
    {
        if (Atraso > TimeSpan.Zero) await Task.Delay(Atraso, ct);

        object resultado = chamada.Etapa switch
        {
            Etapas.Triagem => Triagem(chamada.Metadados.GetValueOrDefault("pedido", "Tema")),
            Etapas.JuizSimilaridade => new { ids_iguais = Array.Empty<string>() },
            Etapas.Roteiro => Roteiro(chamada.Metadados.GetValueOrDefault("titulo", "Tema")),
            Etapas.Revisao => Aula(
                chamada.Metadados.GetValueOrDefault("titulo", "Aula"),
                chamada.Metadados.GetValueOrDefault("blocos", "texto").Split(',').ToHashSet(), revisao: true),
            Etapas.Aula => Aula(
                chamada.Metadados.GetValueOrDefault("titulo", "Aula"),
                chamada.Metadados.GetValueOrDefault("blocos", "texto,resumo").Split(',').ToHashSet()),
            Etapas.Locutor => new { trechos = new[] { new { bloco = -1, texto = chamada.Metadados.GetValueOrDefault("titulo", "Aula"), estrangeiro = false } } },
            Etapas.Professor => new { resposta = "**(simulado)** Boa pergunta! Pense no exemplo da aula: a ideia central é a mesma, só muda o contexto. Se quiser, peça um exemplo." },
            _ => throw new ErroIaException($"Etapa desconhecida no simulado: {chamada.Etapa}", permanente: true),
        };

        return new RespostaIa
        {
            Json = JsonSerializer.SerializeToElement(resultado),
            Modelo = $"simulado:{chamada.Modelo}",
        };
    }

    private static object Triagem(string pedido)
    {
        var texto = pedido.ToLowerInvariant();
        var genero =
            texto.Contains("python") || texto.Contains("programa") || texto.Contains("javascript") || texto.Contains("c#") ? "programacao"
            : texto.Contains("receita") || texto.Contains("cozinha") || texto.Contains("pão") || texto.Contains("bolo") ? "culinaria"
            : texto.Contains("excel") || texto.Contains("photoshop") || texto.Contains("figma") ? "ferramentas-software"
            : texto.Contains("gestão") || texto.Contains("negócio") || texto.Contains("empresa") ? "negocios-gestao"
            : texto.Contains("inglês") || texto.Contains("espanhol") ? "idiomas"
            : "geral";

        var palavras = texto.Split([' ', ',', '.'], StringSplitOptions.RemoveEmptyEntries)
            .Where(p => p.Length > 3).Distinct().Take(6).ToArray();

        return new
        {
            permitido = true,
            motivo_bloqueio = (string?)null,
            genero,
            titulo_canonico = char.ToUpperInvariant(pedido.Trim()[0]) + pedido.Trim()[1..],
            palavras_chave = palavras,
        };
    }

    private static object Roteiro(string titulo)
    {
        string[] modulos = ["Primeiros passos", "Fundamentos", "Na prática", "Projeto final"];
        return new
        {
            titulo,
            descricao = $"[Conteúdo simulado] Um curso introdutório sobre {titulo.ToLowerInvariant()}, do zero à prática.",
            publico_alvo = "Iniciantes curiosos",
            pre_requisitos = Array.Empty<string>(),
            objetivos = new[] { "Entender os conceitos principais", "Aplicar o conhecimento em situações reais" },
            ficha_do_curso = new[] { "Personagem fixo: Ana, iniciante, que aprende junto com o aluno" },
            aviso = (string?)null,
            idioma_alvo = (string?)null,
            capa = new { prompt_imagem = $"Minimal cover illustration about {titulo}", alt = titulo },
            modulos = modulos.Select((m, i) => new
            {
                titulo = m,
                objetivo = $"Objetivo do módulo {i + 1}",
                aulas = Enumerable.Range(1, 3).Select(a => new
                {
                    titulo = $"{m} — parte {a}",
                    formato = "explicacao",
                    abertura = "Ana encara o tema pela primeira vez.",
                    pratica = "Aplicar a ideia central num caso do dia a dia.",
                    objetivo = $"Dominar a parte {a} de {m.ToLowerInvariant()}",
                    conceitos_chave = new[] { "conceito A", "conceito B" },
                    blocos_planejados = new[] { "texto", "dica", "resumo" },
                    exemplos_sugeridos = new[] { "exemplo do cotidiano" },
                    visuais = a == 2 ? new[] { new { tipo = "diagrama", descricao = "Fluxo do processo" } } : [],
                    notas_para_redator = "Tom leve e direto.",
                    minutos_estimados = 10,
                }).ToArray(),
            }).ToArray(),
        };
    }

    private static object Aula(string titulo, HashSet<string> permitidos, bool revisao = false)
    {
        var abertura = new { markdown = $"**[Conteúdo simulado]** Esta é a aula *{titulo}*. Quando a chave da API estiver configurada, este texto será escrito pelo Claude seguindo o roteiro do curso." };
        var blocos = new List<object>
        {
            new { tipo = "texto", markdown = "Por enquanto, ele serve para testar a navegação, o progresso e o modo leitura." },
            new { tipo = "dica", texto = "Leia com calma e pratique logo em seguida: a fixação vem da prática." },
            new { tipo = "diagrama", mermaid = "flowchart LR\n  A[Entender] --> B[Praticar] --> C[Revisar]", legenda = "O ciclo de aprendizagem desta aula" },
        };

        if (permitidos.Contains("imagem"))
            blocos.Add(new { tipo = "imagem", prompt = $"Illustration about {titulo}", estilo = "ilustracao", alt = titulo, legenda = "Ilustração da aula" });

        if (permitidos.Contains("passo_a_passo"))
            blocos.Add(new
            {
                tipo = "passo_a_passo", titulo = "Mão na massa",
                passos = new[]
                {
                    new { titulo = "Prepare", descricao = "Separe o que vai precisar.", dica = (string?)null },
                    new { titulo = "Execute", descricao = "Siga o procedimento com atenção.", dica = (string?)"Vá devagar na primeira vez." },
                },
            });

        var pratica = new[]
        {
            new
            {
                enunciado = "Qual é a melhor forma de fixar o conteúdo?", modalidade = "multipla_escolha",
                alternativas = (string[]?)["Só ler", "Ler e praticar", "Pular a aula"],
                resposta = "Ler e praticar", explicacao = "A prática ativa consolida o aprendizado.", retoma = (string?)null,
            },
        };

        var resumo = new { pontos = new[] { "Você conheceu o tema da aula.", "Praticar é essencial." }, gancho = "Na próxima aula, a Ana coloca isso em prática." };
        return revisao
            ? new { abertura, blocos, pratica, resumo, alteracoes = Array.Empty<string>() }
            : (object)new { abertura, blocos, pratica, resumo };
    }
}
