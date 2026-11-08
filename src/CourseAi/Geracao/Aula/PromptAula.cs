using System.Text;
using System.Text.Json;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Roteiro;

namespace CourseAi.Geracao.Aula;

public static class PromptAula
{
    public const string RegrasGerais = """
        Você é o redator de um curso online curto e agradável. Escreva UMA aula seguindo o plano da aula e o roteiro
        do curso. Você vê só esta aula; o roteiro já decidiu o que vem antes e depois, e como ela começa.

        A resposta tem três partes:
        - "abertura": 2 ou 3 frases que realizam o campo "abertura" do plano (a cena, a pergunta ou o fato que fisga).
        - "blocos": o corpo da aula.
        - "resumo": até 3 pontos curtos e um "gancho" de uma frase para a próxima aula (ou o fechamento do curso).

        Como escrever:
        - Português do Brasil, tom de conversa: próximo, leve (um toque de humor quando couber), frases curtas.
          A aula também é narrada em áudio: escreva para ser lida E ouvida.
        - Entre 400 e 800 palavras. Uma ideia central; corte tudo o que não a serve.
        - Siga o "formato" do plano: cena (narre a situação ou mostre um diálogo e tire a lição dela), passo_a_passo,
          desafio (apresente o problema, deixe o aluno pensar, depois resolva), mito_verdade, comparacao, caso_real
          ou explicacao. Siga também "conceitos_chave", "exemplos_sugeridos" e "notas_para_redator".
        - Vá direto ao conteúdo depois da abertura: não anuncie o que a aula vai ensinar nem recapitule as anteriores.
          Cada informação aparece num lugar só.
        - Listas (vocabulário, materiais, atalhos, checklist): só o essencial, no máximo 8 itens, todos usados na aula.
        - No máximo 1 dica, 1 alerta (só se houver risco real nesta aula) e 2 exercícios, sempre numa situação
          realista e não óbvia.
        - Respeite a "ficha_do_curso": mesmos personagens, números, versões e termos. Os números de um exemplo
          devem fechar com as tabelas e com os outros exemplos da aula.
        - O "aviso" do curso (se existir) já é mostrado pela plataforma: não repita avisos gerais na aula.
        - Precisão acima de tudo: na dúvida, generalize em vez de inventar números, datas, leis ou citações.
          Atalhos, menus e comandos: só os que você tem certeza; se não souber o equivalente no Mac, deixe null.
        - Pronúncia (cursos de idiomas): use o bloco "pronuncia" (sílabas com a tônica em MAIÚSCULAS); não descreva
          pronúncia em texto corrido.
        - Se o plano pede "diagrama", inclua um bloco "diagrama" com Mermaid válido (flowchart, sequence, mindmap ou
          timeline), rótulos curtos em português e sem estilos. Se pede "imagem", inclua um bloco "imagem" com
          "prompt" em inglês, detalhado e sem texto na imagem.
        - Em "texto", markdown simples: parágrafos, **negrito**, listas curtas. Sem títulos de nível 1.
          Use apenas os blocos permitidos.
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
    public static readonly IReadOnlyList<string> BlocosMinimos = ["texto", "dica"];

    /// <summary>
    /// Tipos de bloco do schema desta aula: os que o roteiro planejou + os essenciais + a mídia planejada,
    /// sempre dentro do que o gênero permite e limitados a <see cref="MaxTiposPorAula"/>.
    /// Pedir só o necessário mantém o schema pequeno e a aula fiel ao plano.
    /// </summary>
    public static IReadOnlyList<string> BlocosDaAula(AulaRoteiro plano, IEnumerable<string> permitidosGenero)
    {
        var permitidos = permitidosGenero.ToHashSet();
        // "resumo" não é bloco do corpo: é uma parte fixa da resposta (ver Schema).
        var essenciais = new List<string> { "texto", "dica", "alerta" };
        if (plano.Midia.Tipo is "diagrama" or "imagem") essenciais.Insert(1, plano.Midia.Tipo);

        return essenciais.Concat(plano.BlocosPlanejados)
            .Where(permitidos.Contains)
            .Where(t => t != "resumo" && SchemasBlocos.ContainsKey(t))
            .Distinct()
            .Take(MaxTiposPorAula)
            .ToList();
    }

    /// <summary>Schema da resposta: {"blocos": [...]}, com uma variante por tipo de bloco permitido.</summary>
    public static JsonElement Schema(IEnumerable<string> blocosPermitidos)
    {
        var variantes = blocosPermitidos
            .Where(t => t != "resumo" && SchemasBlocos.ContainsKey(t))
            .Select(tipo => SchemaVariante(tipo, SchemasBlocos[tipo]));

        // A aula tem três partes fixas: abertura → corpo (blocos) → resumo com gancho. A estrutura garante a ordem
        // e a presença de cada parte; o corpo é a única parte livre.
        return JsonIa.Schema($$"""
            {
              "type": "object",
              "additionalProperties": false,
              "required": ["abertura", "blocos", "resumo"],
              "properties": {
                "abertura": {
                  "type": "object", "additionalProperties": false, "required": ["markdown"],
                  "properties": {
                    "markdown": { "type": "string", "description": "2 ou 3 frases que abrem a aula, seguindo o campo 'abertura' do plano." }
                  }
                },
                "blocos": { "type": "array", "items": { "anyOf": [{{string.Join(",", variantes)}}] } },
                "resumo": {
                  "type": "object", "additionalProperties": false, "required": ["pontos", "gancho"],
                  "properties": {
                    "pontos": { "type": "array", "items": { "type": "string" }, "description": "No máximo 3 pontos curtos com o essencial da aula." },
                    "gancho": { "type": "string", "description": "Uma frase que dá vontade de ver a próxima aula (ou fecha o curso, na última)." }
                  }
                }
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
        ["resumo"] = ($"\"pontos\": {ListaTexto}, \"gancho\": {TextoOpcional}", "pontos"),
        // O contrato de cada campo vai no próprio schema: "silabas" é a grafia original dividida, não uma transcrição.
        ["pronuncia"] = (
            "\"itens\": " + ListaDe(Objeto(
                "\"palavra\": { \"type\": \"string\", \"description\": \"A palavra ou expressão no idioma do curso.\" }, " +
                "\"silabas\": { \"type\": \"string\", \"description\": \"A MESMA palavra, com a grafia original, dividida em sílabas por hífen e com a sílaba tônica em MAIÚSCULAS (ex.: va-CA-tion, PASS-port, re-ser-VA-tion). Não é uma transcrição de como se lê.\" }, " +
                "\"observacao\": { \"type\": [\"string\", \"null\"], \"description\": \"Como articular o som, descrito em palavras (ex.: língua entre os dentes; vogal longa), ou null.\" }",
                "\"palavra\", \"silabas\", \"observacao\"")),
            "itens"),
        ["checklist"] = ($"\"itens\": {ListaTexto}", "itens"),
    };

    /// <summary>Tipos com schema definido (deve coincidir com o catálogo de blocos).</summary>
    public static IReadOnlyCollection<string> TiposComSchema => SchemasBlocos.Keys;
}
