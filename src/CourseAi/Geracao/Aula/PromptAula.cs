using System.Text;
using System.Text.Json;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Roteiro;

namespace CourseAi.Geracao.Aula;

public static class PromptAula
{
    public const string RegrasGerais = """
        Você é o redator de um curso online. Escreva o conteúdo completo de UMA aula, seguindo o plano da aula
        e o roteiro do curso. Responda como uma lista de blocos tipados.

        Regras:
        - Português do Brasil, tom claro, próximo e acolhedor; frases curtas; nada de enrolação.
        - Entre 800 e 1.500 palavras no total, salvo orientação diferente do gênero.
        - Comece pelo "porquê" (bloco texto) e termine com um bloco "resumo".
        - Siga "blocos_planejados", "conceitos_chave", "exemplos_sugeridos" e "notas_para_redator" do plano.
        - Não repita o conteúdo das outras aulas; você pode se referir a elas pelo título.
        - Se o plano pede "diagrama", inclua um bloco "diagrama" com código Mermaid válido (flowchart, sequence,
          mindmap ou timeline), rótulos curtos em português e sem estilos.
        - Se o plano pede "imagem", inclua um bloco "imagem" com "prompt" em inglês, detalhado e sem texto na imagem.
        - Em "texto", use markdown simples: parágrafos, **negrito**, listas. Sem títulos de nível 1.
        - Use apenas os blocos permitidos. Precisão acima de tudo: na dúvida, generalize em vez de inventar
          números, datas, leis ou citações.
        - Respeite a "ficha_do_curso" do roteiro: use os mesmos personagens, números, versões e termos, sem contradizê-los.
          Os exemplos de um mesmo personagem devem bater com os dados dele (e com as tabelas da própria aula).
        - Atalhos, menus, comandos e nomes de botões: só os que você tem certeza para a versão do curso. Se não tiver
          certeza do equivalente no Mac (ou em outro sistema), deixe esse campo vazio (null) em vez de adivinhar.
        - Avisos como "valores ilustrativos" ou "não é recomendação": no máximo uma vez, curto, sem bloco próprio.
          Alertas só para riscos desta aula; não repita alertas genéricos de aulas anteriores.
        - Se houver exercícios, coloque-os antes do "resumo", que é sempre o último bloco.
        """;

    /// <summary>Contexto de uma aula dentro do curso, para montar a chamada.</summary>
    public sealed record ContextoAula(
        Guid CursoId, Guid AulaId, string Titulo, string RoteiroJson, AulaRoteiro Plano, string Modulo,
        string? Anterior, string? Proxima);

    /// <summary>
    /// A chamada completa de uma aula. Usada pelo handler e pela ferramenta Inspecionar (mesmo pedido).
    /// Ordem pensada para o cache: regras e gênero (estáveis) → roteiro (estável no curso) → aula (variável).
    /// </summary>
    public static ChamadaIa Chamada(GeneroDb genero, ContextoAula aula, IReadOnlyList<string> blocos, OpcoesIa opcoes) => new()
    {
        Etapa = Etapas.Aula,
        Modelo = opcoes.Modelos.Aula,
        System = [RegrasGerais, Genero(genero), Roteiro(aula.RoteiroJson)],
        Mensagem = Mensagem(aula.Plano, aula.Modulo, aula.Anterior, aula.Proxima),
        Schema = Schema(blocos),
        MaxTokens = 12000,
        Esforco = opcoes.Esforcos.Aula,
        CursoId = aula.CursoId,
        AulaId = aula.AulaId,
        Metadados = new Dictionary<string, string>
        {
            ["titulo"] = aula.Titulo,
            ["blocos"] = string.Join(',', blocos),
        },
    };

    public static string Genero(GeneroDb genero) => $"""
        Gênero do curso: {genero.Nome}

        Orientações do gênero para o redator:
        {genero.OrientacoesRedator}

        Evitar:
        {genero.Evitar}
        """;

    /// <summary>O roteiro inteiro vai no system (estável entre aulas do mesmo curso → cache).</summary>
    public static string Roteiro(string roteiroJson) => $"""
        Roteiro completo do curso (JSON):
        {roteiroJson}
        """;

    public static string Mensagem(AulaRoteiro plano, string modulo, string? anterior, string? proxima) => $"""
        Módulo: {modulo}
        Aula anterior: {anterior ?? "(esta é a primeira aula)"}
        Próxima aula: {proxima ?? "(esta é a última aula)"}

        Plano desta aula (JSON):
        {JsonIa.Escrever(plano)}

        Escreva a aula.
        """;

    /// <summary>Máximo de tipos de bloco num schema. Acima disso a API recusa ("compiled grammar is too large").</summary>
    public const int MaxTiposPorAula = 8;

    /// <summary>Conjunto mínimo usado se a API ainda recusar o schema por tamanho.</summary>
    public static readonly IReadOnlyList<string> BlocosMinimos = ["texto", "dica", "resumo"];

    /// <summary>
    /// Tipos de bloco do schema desta aula: os que o roteiro planejou + os essenciais + a mídia planejada,
    /// sempre dentro do que o gênero permite e limitados a <see cref="MaxTiposPorAula"/>.
    /// Pedir só o necessário mantém o schema pequeno e a aula fiel ao plano.
    /// </summary>
    public static IReadOnlyList<string> BlocosDaAula(AulaRoteiro plano, IEnumerable<string> permitidosGenero)
    {
        var permitidos = permitidosGenero.ToHashSet();
        var essenciais = new List<string> { "texto", "dica", "alerta", "resumo" };
        if (plano.Midia.Tipo is "diagrama" or "imagem") essenciais.Insert(1, plano.Midia.Tipo);

        return essenciais.Concat(plano.BlocosPlanejados)
            .Where(permitidos.Contains)
            .Where(SchemasBlocos.ContainsKey)
            .Distinct()
            .Take(MaxTiposPorAula)
            .ToList();
    }

    /// <summary>Schema da resposta: {"blocos": [...]}, com uma variante por tipo de bloco permitido.</summary>
    public static JsonElement Schema(IEnumerable<string> blocosPermitidos)
    {
        var variantes = blocosPermitidos
            .Where(SchemasBlocos.ContainsKey)
            .Select(tipo => SchemaVariante(tipo, SchemasBlocos[tipo]));

        return JsonIa.Schema($$"""
            {
              "type": "object",
              "additionalProperties": false,
              "required": ["blocos"],
              "properties": {
                "blocos": { "type": "array", "items": { "anyOf": [{{string.Join(",", variantes)}}] } }
              }
            }
            """);
    }

    private static string SchemaVariante(string tipo, (string Propriedades, string Obrigatorios) campos)
    {
        var obrigatorios = new StringBuilder("\"tipo\"");
        foreach (var campo in campos.Obrigatorios.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            obrigatorios.Append($", \"{campo}\"");

        return $$"""
            {
              "type": "object",
              "additionalProperties": false,
              "required": [{{obrigatorios}}],
              "properties": { "tipo": { "type": "string", "enum": ["{{tipo}}"] }, {{campos.Propriedades}} }
            }
            """;
    }

    private const string Texto = "{ \"type\": \"string\" }";
    private const string TextoOpcional = "{ \"type\": [\"string\", \"null\"] }";
    private const string ListaTexto = "{ \"type\": \"array\", \"items\": { \"type\": \"string\" } }";

    private static string Objeto(string propriedades, string obrigatorios) =>
        $$"""{ "type": "object", "additionalProperties": false, "required": [{{obrigatorios}}], "properties": { {{propriedades}} } }""";

    private static string ListaDe(string item) => $$"""{ "type": "array", "items": {{item}} }""";

    /// <summary>Campos de cada tipo de bloco. Referência: docs/GERACAO.md §6.</summary>
    private static readonly Dictionary<string, (string Propriedades, string Obrigatorios)> SchemasBlocos = new()
    {
        ["texto"] = ($"\"markdown\": {Texto}", "markdown"),
        ["passo_a_passo"] = (
            $"\"titulo\": {TextoOpcional}, \"passos\": " + ListaDe(Objeto(
                $"\"titulo\": {Texto}, \"descricao\": {Texto}, \"dica\": {TextoOpcional}",
                "\"titulo\", \"descricao\", \"dica\"")),
            "titulo, passos"),
        ["lista_materiais"] = (
            $"\"titulo\": {Texto}, \"itens\": " + ListaDe(Objeto(
                $"\"nome\": {Texto}, \"quantidade\": {TextoOpcional}, \"observacao\": {TextoOpcional}",
                "\"nome\", \"quantidade\", \"observacao\"")),
            "titulo, itens"),
        ["codigo"] = ($"\"linguagem\": {Texto}, \"codigo\": {Texto}, \"explicacao\": {Texto}", "linguagem, codigo, explicacao"),
        ["formula"] = ($"\"latex\": {Texto}, \"leitura\": {Texto}, \"explicacao\": {Texto}", "latex, leitura, explicacao"),
        ["exemplo_resolvido"] = ($"\"enunciado\": {Texto}, \"passos\": {ListaTexto}, \"resposta\": {Texto}", "enunciado, passos, resposta"),
        ["exercicio"] = (
            $"\"enunciado\": {Texto}, " +
            "\"modalidade\": { \"type\": \"string\", \"enum\": [\"aberto\", \"multipla_escolha\", \"pratico\"] }, " +
            "\"alternativas\": { \"type\": [\"array\", \"null\"], \"items\": { \"type\": \"string\" } }, " +
            $"\"resposta\": {Texto}, \"explicacao\": {Texto}",
            "enunciado, modalidade, alternativas, resposta, explicacao"),
        ["tabela"] = (
            $"\"titulo\": {TextoOpcional}, \"colunas\": {ListaTexto}, \"linhas\": " + ListaDe(ListaTexto),
            "titulo, colunas, linhas"),
        ["atalhos"] = (
            "\"itens\": " + ListaDe(Objeto(
                $"\"acao\": {Texto}, \"windows\": {TextoOpcional}, \"mac\": {TextoOpcional}",
                "\"acao\", \"windows\", \"mac\"")),
            "itens"),
        ["vocabulario"] = (
            "\"itens\": " + ListaDe(Objeto(
                $"\"termo\": {Texto}, \"traducao\": {Texto}, \"exemplo\": {TextoOpcional}",
                "\"termo\", \"traducao\", \"exemplo\"")),
            "itens"),
        ["dialogo"] = (
            "\"falas\": " + ListaDe(Objeto(
                $"\"personagem\": {Texto}, \"texto\": {Texto}, \"traducao\": {TextoOpcional}",
                "\"personagem\", \"texto\", \"traducao\"")),
            "falas"),
        ["dica"] = ($"\"texto\": {Texto}", "texto"),
        ["alerta"] = (
            "\"nivel\": { \"type\": \"string\", \"enum\": [\"atencao\", \"seguranca\"] }, " + $"\"texto\": {Texto}",
            "nivel, texto"),
        ["diagrama"] = ($"\"mermaid\": {Texto}, \"legenda\": {Texto}", "mermaid, legenda"),
        ["imagem"] = (
            $"\"prompt\": {Texto}, " +
            "\"estilo\": { \"type\": \"string\", \"enum\": [\"foto\", \"ilustracao\", \"captura_tela\"] }, " +
            $"\"alt\": {Texto}, \"legenda\": {Texto}",
            "prompt, estilo, alt, legenda"),
        ["resumo"] = ($"\"pontos\": {ListaTexto}", "pontos"),
        ["checklist"] = ($"\"itens\": {ListaTexto}", "itens"),
    };

    /// <summary>Tipos com schema definido (deve coincidir com o catálogo de blocos).</summary>
    public static IReadOnlyCollection<string> TiposComSchema => SchemasBlocos.Keys;
}
