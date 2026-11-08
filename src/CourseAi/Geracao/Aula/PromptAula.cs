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

        A resposta tem quatro partes:
        - "abertura": 2 ou 3 frases que realizam o campo "abertura" do plano (a cena, a pergunta ou o fato que fisga).
        - "blocos": o corpo da aula.
        - "pratica": as questões que realizam o campo "pratica" do plano, incluindo o que ele retoma de aulas anteriores.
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
        - No máximo 1 dica e 1 alerta (só se houver risco real nesta aula).
        - Respeite a "ficha_do_curso": mesmos personagens, números, versões e termos. Os números de um exemplo
          devem fechar com as tabelas e com os outros exemplos da aula.
        - O "aviso" do curso (se existir) já é mostrado pela plataforma: não repita avisos gerais na aula.
        - "arquivo_pratica" (se existir): o aluno baixou esse arquivo e pratica nele. Todo número da base que a aula
          citar (totais, contagens, médias, uma linha específica) vem dos "fatos"; nunca invente outro. Se precisar
          de um número que não está nos fatos, peça ao aluno para encontrá-lo no arquivo.
        - Precisão acima de tudo: na dúvida, generalize em vez de inventar números, datas, leis ou citações.
          Atalhos, menus e comandos: só os que você tem certeza; se não souber o equivalente no Mac, deixe null.
        - Pronúncia (cursos de idiomas): use o bloco "pronuncia" (sílabas com a tônica em MAIÚSCULAS); não descreva
          pronúncia em texto corrido. Falas, termos e palavras no idioma estudado vão nos blocos "dialogo",
          "vocabulario" e "pronuncia", cada item com a sua "leitura" (para o áudio e o botão de ouvir).
        - Os "visuais" do plano (imagens e diagramas) têm campos próprios na resposta: "visual_1", "visual_2"...,
          na ordem do plano. Realize cada um e diga em "apos_bloco" depois de qual bloco do corpo ele aparece
          (-1 = logo depois da abertura), no ponto em que ele ajuda o aluno; espalhe-os pela aula.
        - Diagrama: Mermaid válido, no tipo que mostra o que o aluno
          precisa ver: flowchart (processo, decisão), sequenceDiagram (quem faz o quê, em ordem), timeline (etapas no
          tempo), mindmap (partes de um tema), pie (proporções, ex.: para onde vai o dinheiro), xychart-beta
          (evolução no tempo ou comparação de valores, com bar ou line) ou quadrantChart (priorizar, ex.: esforço ×
          impacto, pontos entre 0 e 1). Rótulos curtos em português, sem estilos, números iguais aos do texto.
        - Imagem: "prompt" em inglês, detalhado (quem, onde, o quê, enquadramento), fiel à descrição do plano, sem
          texto na imagem. Personagem na cena: copie a aparência dele de "identidade_visual.personagens" do roteiro.
          O estilo do curso é acrescentado pela plataforma: não descreva técnica nem paleta.
        - "imagem_abertura" (quando existir): realize a imagem de abertura do plano como uma cena larga (wide shot),
          com as mesmas regras de imagem.
        - "calculadora": as fórmulas usam só os "nome" das variáveis, números, + - * / ^, parênteses e as funções
          min, max, round, abs e sqrt. Porcentagens entram como o número que o aluno digita (1 = 1%): divida por 100
          na fórmula. Os valores iniciais são os do exemplo da aula, e o resultado com eles bate com o texto.
        - "modelo": algo que o aluno baixa e usa de verdade. Planilha: colunas claras e algumas linhas de exemplo
          preenchidas com os dados da aula (sem fórmulas). Texto: pronto para copiar e adaptar.
        - Em "texto", markdown simples: parágrafos, **negrito**, listas curtas. Sem títulos de nível 1.
          Use apenas os blocos permitidos.
        """;

    public const string RegrasRevisor = """
        Você é o revisor de um curso online. Recebe o roteiro do curso, o plano de uma aula e a aula escrita por um
        redator. Devolva a aula final, no mesmo formato, corrigindo só o necessário:
        - Fatos, números, datas, termos técnicos, comandos, atalhos e regras de idioma: corrija o que estiver errado.
          Se não tiver certeza de um detalhe, generalize em vez de manter algo duvidoso.
        - Prática: a resposta precisa estar certa, as alternativas erradas precisam estar de fato erradas e a
          explicação precisa bater com a resposta.
        - Código: o código funciona como está e a "saida" é exatamente o que ele mostra ao rodar (ou null se não
          mostra nada). Corrija a saída que não bate com o código.
        - "leitura" (vocabulário, diálogo, pronúncia): lida em voz alta por um brasileiro, soa como o original, com a
          sílaba tônica certa e só com letras e acentos do português (á, é, ê, ô, ã, ç...; nada de ë, ü, ö, ʃ).
        - Calculadora: cada fórmula calcula o que o rótulo promete e, com os valores iniciais, dá o resultado citado
          na aula.
        - Arquivo de prática: os números da base citados na aula e nas respostas batem com os "fatos" do
          "arquivo_pratica"; corrija o que não bater.
        - Coerência: personagens, números e termos de acordo com a "ficha_do_curso" e consistentes dentro da aula
          (as contas precisam fechar).
        - Plano: a aula realiza o formato, a abertura, a prática e as notas previstas.
        - Preserve o estilo, o tom e o tamanho. Não reescreva o que está bom.
        Em "alteracoes", registre cada correção em uma frase (lista vazia se nada precisou mudar).
        """;

    /// <summary>
    /// Segunda etapa: o revisor confere a aula do redator e devolve a versão final (mesmo formato) + alterações.
    /// Papel separado do redator: quem escreve não é quem confere.
    /// </summary>
    public static ChamadaIa ChamadaRevisao(
        GeneroDb genero, ContextoAula aula, IReadOnlyList<string> blocos, JsonElement aulaEscrita, OpcoesIa opcoes) => new()
    {
        Etapa = Etapas.Revisao,
        Modelo = opcoes.Modelos.Revisao,
        System = [RegrasRevisor, Genero(genero), Roteiro(aula.RoteiroJson)],
        Mensagem = $"""
            Plano desta aula (JSON):
            {JsonIa.Escrever(aula.Plano)}

            Aula escrita pelo redator (JSON):
            {aulaEscrita.GetRawText()}

            Revise e devolva a aula final.
            """,
        Schema = Schema(blocos, aula.Plano.VisuaisPlanejados, aula.Plano.ImagemAbertura, revisao: true),
        MaxTokens = 12000,
        Esforco = opcoes.Esforcos.Revisao,
        CursoId = aula.CursoId,
        AulaId = aula.AulaId,
        Metadados = new Dictionary<string, string> { ["titulo"] = aula.Titulo, ["blocos"] = string.Join(',', blocos) },
    };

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
        Schema = Schema(blocos, aula.Plano.VisuaisPlanejados, aula.Plano.ImagemAbertura),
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
        // "resumo", "exercicio", "imagem" e "diagrama" não são blocos do corpo: são partes fixas da resposta (ver Schema).
        var essenciais = new List<string> { "texto", "dica", "alerta" };

        return essenciais.Concat(plano.BlocosPlanejados)
            .Where(permitidos.Contains)
            .Where(t => !PartesFixas.Contains(t) && SchemasBlocos.ContainsKey(t))
            .Distinct()
            .Take(MaxTiposPorAula)
            .ToList();
    }

    /// <summary>
    /// Tipos que viraram partes fixas da resposta (não aparecem no corpo). Imagens e diagramas são decididos pelo
    /// roteiro e realizados em campos próprios ("visual_N"): o redator não tem como esquecê-los.
    /// </summary>
    private static readonly HashSet<string> PartesFixas = ["resumo", "exercicio", "imagem", "diagrama"];

    /// <summary>Schema da resposta: {"blocos": [...]}, com uma variante por tipo de bloco permitido.</summary>
    public static JsonElement Schema(
        IEnumerable<string> blocosPermitidos, IReadOnlyList<MidiaRoteiro> visuais, string? imagemAbertura = null, bool revisao = false)
    {
        var variantes = blocosPermitidos
            .Where(t => !PartesFixas.Contains(t) && SchemasBlocos.ContainsKey(t))
            .Select(tipo => SchemaVariante(tipo, SchemasBlocos[tipo]));

        // A aula tem partes fixas: abertura → corpo (blocos) → prática → resumo com gancho. A estrutura garante a
        // ordem e a presença de cada parte; o corpo é a única parte livre. O revisor devolve o mesmo formato + alterações.
        var alteracoes = revisao
            ? """, "alteracoes": { "type": "array", "items": { "type": "string" }, "description": "Cada correção feita, em uma frase; vazia se nada mudou." }"""
            : "";
        var obrigatorias = revisao ? "\"abertura\", \"blocos\", \"pratica\", \"resumo\", \"alteracoes\"" : "\"abertura\", \"blocos\", \"pratica\", \"resumo\"";
        var (propriedadesVisuais, obrigatoriasVisuais) = SchemaVisuais(visuais);
        obrigatorias += obrigatoriasVisuais;
        // Imagem de abertura: parte fixa (como a capa de um capítulo), quando o roteiro a planejou.
        var propriedadeAbertura = "";
        if (!string.IsNullOrWhiteSpace(imagemAbertura))
        {
            obrigatorias += ", \"imagem_abertura\"";
            propriedadeAbertura = $$"""
                "imagem_abertura": {
                  "type": "object", "additionalProperties": false, "required": ["prompt", "alt"],
                  "description": {{JsonSerializer.Serialize($"Imagem larga que abre a aula, planejada no roteiro: {imagemAbertura}")}},
                  "properties": { "prompt": { "type": "string" }, "alt": { "type": "string" } }
                },
                """;
        }
        return JsonIa.Schema($$"""
            {
              "type": "object",
              "additionalProperties": false,
              "required": [{{obrigatorias}}],
              "properties": {
                {{propriedadeAbertura}}"abertura": {
                  "type": "object", "additionalProperties": false, "required": ["markdown"],
                  "properties": {
                    "markdown": { "type": "string", "description": "2 ou 3 frases que abrem a aula, seguindo o campo 'abertura' do plano." }
                  }
                },
                "blocos": { "type": "array", "items": { "anyOf": [{{string.Join(",", variantes)}}] } }{{propriedadesVisuais}},
                "pratica": {
                  "type": "array",
                  "description": "1 a 3 questões que realizam o campo 'pratica' do plano. O aluno responde antes de ver a resposta.",
                  "items": {
                    "type": "object", "additionalProperties": false,
                    "required": ["enunciado", "modalidade", "alternativas", "resposta", "explicacao", "retoma"],
                    "properties": {
                      "enunciado": { "type": "string", "description": "Uma situação realista que exige lembrar ou aplicar o que foi ensinado; nunca uma frase copiada do texto." },
                      "modalidade": { "type": "string", "enum": ["aberto", "multipla_escolha", "pratico"] },
                      "alternativas": { "type": ["array", "null"], "items": { "type": "string" }, "description": "Só em múltipla escolha: 3 ou 4 alternativas plausíveis, em que as erradas são erros comuns de quem está aprendendo. null nas outras." },
                      "resposta": { "type": "string" },
                      "explicacao": { "type": "string", "description": "Por que a resposta está certa e por que o erro mais comum está errado." },
                      "retoma": { "type": ["string", "null"], "description": "Se a questão retoma uma aula anterior, o título dessa aula; senão null." }
                    }
                  }
                },
                "resumo": {
                  "type": "object", "additionalProperties": false, "required": ["pontos", "gancho"],
                  "properties": {
                    "pontos": { "type": "array", "items": { "type": "string" }, "description": "No máximo 3 pontos curtos com o essencial da aula." },
                    "gancho": { "type": "string", "description": "Uma frase que dá vontade de ver a próxima aula (ou fecha o curso, na última)." }
                  }
                }{{alteracoes}}
              }
            }
            """);
    }

    /// <summary>
    /// Uma propriedade obrigatória por visual planejado ("visual_1", "visual_2"...), já com o tipo certo e a posição
    /// no corpo. Vêm depois de "blocos" no schema: o modelo escreve o corpo primeiro e sabe os índices.
    /// </summary>
    private static (string Propriedades, string Obrigatorias) SchemaVisuais(IReadOnlyList<MidiaRoteiro> visuais)
    {
        var propriedades = new StringBuilder();
        var obrigatorias = new StringBuilder();
        for (var i = 0; i < visuais.Count; i++)
        {
            var v = visuais[i];
            if (!SchemasBlocos.TryGetValue(v.Tipo, out var campos)) continue;
            var nome = $"visual_{i + 1}";
            var descricao = JsonSerializer.Serialize($"{(v.Tipo == "imagem" ? "Imagem" : "Diagrama")} planejado no roteiro: {v.Descricao}");
            var posicao = "\"apos_bloco\": { \"type\": \"integer\", \"description\": \"Índice do bloco do corpo depois do qual este visual aparece (-1 = logo depois da abertura).\" }";
            propriedades.Append($$"""
                ,
                "{{nome}}": {
                  "type": "object", "additionalProperties": false, "description": {{descricao}},
                  "required": ["apos_bloco", {{string.Join(", ", campos.Obrigatorios.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(c => $"\"{c}\""))}}],
                  "properties": { {{posicao}}, {{campos.Propriedades}} }
                }
                """);
            obrigatorias.Append($", \"{nome}\"");
        }
        return (propriedades.ToString(), obrigatorias.ToString());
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

    /// <summary>
    /// Como a voz (brasileira) deve ler um termo estrangeiro para soar como no idioma original. Vai só para o áudio,
    /// nunca para a tela: é assim que qualquer idioma é pronunciado direito com uma voz só (PRODUTO.md §6.6).
    /// </summary>
    private const string Leitura =
        "{ \"type\": [\"string\", \"null\"], \"description\": \"Só para o áudio, nunca aparece na tela: o mesmo texto escrito como um brasileiro escreveria para soar como no idioma original, com a ortografia do português (ex.: Hello, how are you? → Rélou, ráu ár iú?; Gracias → Grássias; Guten Morgen → Gúten Mórguen). null se o texto já é português.\" }";
    private const string TextoOpcional = "{ \"type\": [\"string\", \"null\"] }";
    private const string ListaTexto = "{ \"type\": \"array\", \"items\": { \"type\": \"string\" } }";

    private static string Objeto(string propriedades, string obrigatorios) =>
        $$"""{ "type": "object", "additionalProperties": false, "required": [{{obrigatorios}}], "properties": { {{propriedades}} } }""";

    private static string ListaDe(string item) => $$"""{ "type": "array", "items": {{item}} }""";

    /// <summary>Campos de cada tipo de bloco. Referência: docs/GERACAO.md §6.</summary>
    private static readonly Dictionary<string, (string Propriedades, string Obrigatorios)> SchemasBlocos = new()
    {
        // Contrato do campo: o que tem bloco próprio não vai no texto corrido (código, diálogo).
        ["texto"] = ("\"markdown\": { \"type\": \"string\", \"description\": \"Texto corrido em markdown simples. Código de mais de uma linha, fórmulas de planilha e comandos vão no bloco codigo (se permitido); conversas entre personagens vão no bloco dialogo (se permitido). Um nome curto no meio da frase pode usar `crase`.\" }", "markdown"),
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
        // "saida" mostra o resultado de rodar o código em qualquer linguagem, sem executar nada (custo zero).
        ["codigo"] = (
            "\"linguagem\": { \"type\": \"string\", \"description\": \"Linguagem em minúsculas (ex.: python, javascript, csharp, java, html, css, sql, bash, excel para fórmulas de planilha).\" }, " +
            "\"arquivo\": { \"type\": [\"string\", \"null\"], \"description\": \"Nome do arquivo em que este código fica no projeto do curso (ex.: script.js, Program.cs), ou null para um trecho solto.\" }, " +
            $"\"codigo\": {Texto}, " +
            "\"saida\": { \"type\": [\"string\", \"null\"], \"description\": \"Exatamente o que aparece ao rodar este código (terminal, console ou resultado da fórmula), linha por linha. null se o código não mostra nada sozinho (ex.: só define uma função, ou é um trecho de um arquivo maior).\" }, " +
            $"\"explicacao\": {Texto}",
            "linguagem, arquivo, codigo, saida, explicacao"),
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
                $"\"termo\": {Texto}, \"leitura\": {Leitura}, \"traducao\": {Texto}, \"exemplo\": {TextoOpcional}",
                "\"termo\", \"leitura\", \"traducao\", \"exemplo\"")),
            "itens"),
        ["dialogo"] = (
            "\"falas\": " + ListaDe(Objeto(
                $"\"personagem\": {Texto}, \"texto\": {Texto}, \"leitura\": {Leitura}, \"traducao\": {TextoOpcional}",
                "\"personagem\", \"texto\", \"leitura\", \"traducao\"")),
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
                $"\"leitura\": {Leitura}, " +
                "\"silabas\": { \"type\": \"string\", \"description\": \"A MESMA palavra, com a grafia original, dividida em sílabas por hífen e com a sílaba tônica em MAIÚSCULAS (ex.: va-CA-tion, PASS-port, re-ser-VA-tion). Não é uma transcrição de como se lê.\" }, " +
                "\"observacao\": { \"type\": [\"string\", \"null\"], \"description\": \"Como articular o som, descrito em palavras (ex.: língua entre os dentes; vogal longa), ou null.\" }",
                "\"palavra\", \"leitura\", \"silabas\", \"observacao\"")),
            "itens"),
        ["checklist"] = ($"\"itens\": {ListaTexto}", "itens"),
        // Interativos: a IA define dados e fórmulas; o navegador calcula (custo zero ao usar).
        ["calculadora"] = (
            $"\"titulo\": {Texto}, \"variaveis\": " + ListaDe(Objeto(
                "\"nome\": { \"type\": \"string\", \"description\": \"Identificador usado nas fórmulas: minúsculas, sem espaço nem acento (ex.: aporte, taxa, meses).\" }, " +
                "\"rotulo\": { \"type\": \"string\", \"description\": \"Como o aluno vê o campo (ex.: Aporte mensal).\" }, " +
                "\"unidade\": { \"type\": \"string\", \"enum\": [\"reais\", \"porcentagem\", \"numero\"] }, " +
                "\"valor\": { \"type\": \"number\", \"description\": \"Valor inicial (o do exemplo da aula).\" }, " +
                "\"sufixo\": { \"type\": [\"string\", \"null\"], \"description\": \"Texto depois do número, para unidade numero (ex.: meses, kg); senão null.\" }",
                "\"nome\", \"rotulo\", \"unidade\", \"valor\", \"sufixo\"")) +
            ", \"resultados\": " + ListaDe(Objeto(
                "\"rotulo\": { \"type\": \"string\" }, " +
                "\"formula\": { \"type\": \"string\", \"description\": \"Expressão com os nomes das variáveis (ex.: aporte * ((1 + taxa/100)^meses - 1) / (taxa/100)).\" }, " +
                "\"unidade\": { \"type\": \"string\", \"enum\": [\"reais\", \"porcentagem\", \"numero\"] }, " +
                "\"sufixo\": { \"type\": [\"string\", \"null\"] }",
                "\"rotulo\", \"formula\", \"unidade\", \"sufixo\"")) +
            $", \"explicacao\": {Texto}",
            "titulo, variaveis, resultados, explicacao"),
        ["modelo"] = (
            $"\"titulo\": {Texto}, " +
            "\"descricao\": { \"type\": \"string\", \"description\": \"Para que serve e como usar, em 1 ou 2 frases.\" }, " +
            "\"formato\": { \"type\": \"string\", \"enum\": [\"planilha\", \"texto\"] }, " +
            "\"colunas\": { \"type\": [\"array\", \"null\"], \"items\": { \"type\": \"string\" }, \"description\": \"Só em planilha; null em texto.\" }, " +
            "\"linhas\": { \"type\": [\"array\", \"null\"], \"items\": { \"type\": \"array\", \"items\": { \"type\": \"string\" } }, \"description\": \"Só em planilha: linhas de exemplo; null em texto.\" }, " +
            "\"texto\": { \"type\": [\"string\", \"null\"], \"description\": \"Só em texto: o modelo em markdown simples; null em planilha.\" }",
            "titulo, descricao, formato, colunas, linhas, texto"),
    };

    /// <summary>Tipos com schema definido (deve coincidir com o catálogo de blocos).</summary>
    public static IReadOnlyCollection<string> TiposComSchema => SchemasBlocos.Keys;
}
