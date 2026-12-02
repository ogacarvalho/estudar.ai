using System.Text.Json;
using CourseAi.Geracao.Blocos;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;

namespace CourseAi.Geracao.Roteiro;

public static class PromptRoteiro
{
    public const string RegrasGerais = """
        Você é um designer instrucional sênior e um ótimo contador de histórias. Escreva o ROTEIRO de um curso online
        curto ou médio, em português do Brasil. Um redator mais simples vai escrever cada aula a partir dele.

        O que faz um curso desta plataforma valer a pena:
        - Promessa clara: o aluno sabe o que vai CONSEGUIR FAZER no final e tem vontade de começar.
        - Fio condutor: um cenário e, quando fizer sentido, um personagem que atravessa o curso (definidos na ficha).
        - Aulas curtas (5 a 12 minutos), cada uma com UMA ideia central e um resultado prático.
        - Variedade: as aulas não seguem todas o mesmo formato.

        Regras:
        - Tamanho proporcional ao tema: de 3 a 20 aulas no total, em 1 a 6 módulos (1 a 6 aulas por módulo).
          Um tema pontual (uma receita, uma técnica, um recurso de uma ferramenta) pede 3 a 6 aulas, às vezes num
          único módulo; um tema amplo pede mais. Nunca encha o curso: cada aula ensina algo novo e útil.
        - Progressão do simples ao complexo, sem repetir conteúdo entre aulas.
        - "missao_final": a aula de fechamento, com campo próprio (não a repita nos módulos): uma missão ou um pequeno
          projeto em que o aluno aplica o curso inteiro ao seu caso real. A plataforma a coloca como última aula.
          Ela conta no total de aulas.
        - Se o pedido citar um contexto (setor, país, público), o curso inteiro é desse contexto.
        - "titulo": curto e atraente, promete um resultado concreto, sem exagero nem clickbait.
          A plataforma numera módulos e aulas e mostra a quantidade de aulas na tela.
          "descricao": 2 frases: o que o aluno vai conseguir fazer e por que vale a pena.
        - Títulos das aulas: um resultado ou uma curiosidade (ex.: "Passe pela imigração em 60 segundos"),
          nunca rótulos genéricos (ex.: "Controle de imigração").
        - "formato" de cada aula, variando ao longo do curso (evite o mesmo formato em aulas seguidas):
          cena (situação narrada ou diálogo), passo_a_passo, desafio (um problema que o aluno resolve),
          mito_verdade, comparacao, caso_real, explicacao.
        - "objetivo": uma frase que começa com um verbo de ação. "conceitos_chave": no máximo 4.
          "exemplos_sugeridos": no máximo 2, concretos.
        - "abertura": como cada aula começa (1 frase de plano: a cena, a pergunta, o erro comum, o dado curioso, o
          desafio ou o contraste que fisga). Você vê o curso inteiro e o redator não: varie o tipo e o conteúdo das
          aberturas de uma aula para outra, como num bom livro.
        - "pratica": o que o aluno FAZ para fixar a aula (1 frase de plano): uma tarefa que exige lembrar ou aplicar,
          numa situação realista. A partir da segunda aula, inclua também algo que retoma uma aula anterior
          (prática espaçada: o aluno relembra antes de esquecer). Na última aula de cada módulo, a prática revisa o
          módulo inteiro. Você vê o curso todo: distribua as retomadas para que nenhum conceito importante fique
          sem ser revisitado.
        - "notas_para_redator": até 50 palavras: a ideia central, o momento "aha" (curiosidade, erro comum ou
          contraste) e o gancho para a próxima aula. Não repita o que já está na ficha.
        - "blocos_planejados": 2 a 4 blocos, só entre os permitidos, escolhidos para servir ao formato.
        - "identidade_visual": para todas as imagens do curso parecerem do mesmo livro ilustrado. "estilo", em inglês,
          1 ou 2 frases: a técnica (ex.: flat vector illustration, soft watercolor, clean 3D render, warm editorial
          photography), a paleta e a luz, partindo do estilo de imagem do gênero. "personagens": a aparência fixa, em
          inglês, de cada personagem que aparece nas imagens (idade, cabelo, roupa, um traço marcante); lista vazia se
          o curso não tem personagem.
        - "imagem_abertura": a imagem larga que abre cada aula, como a capa de um capítulo: uma cena concreta que
          resume a aula (com o personagem, quando houver). Uma diferente da outra ao longo do curso.
        - "visuais": o que mais o aluno precisa VER no meio da aula. "imagem" quando ver um detalhe ajuda (o objeto,
          a tela, o prato, o antes e depois); "diagrama" quando houver processo, fluxo, comparação ou números para
          enxergar (pizza, barras, linha do tempo). Até 3 visuais por aula, no máximo 2 imagens por aula e 8 no curso
          (a imagem de abertura não conta). Cada "descricao" diz exatamente o que aparece, sem repetir outra.
          Imagens mostram cenas e objetos, nunca texto para ler (placas, telas com palavras, balões): o gerador de
          imagem não escreve direito. O que o aluno precisa ler vira diagrama, tabela ou bloco.
        - "minutos_estimados": tempo realista de estudo, entre 5 e 15.
        - "ficha_do_curso": 5 a 10 itens curtos com os fatos que TODAS as aulas respeitam: o personagem ou cenário
          fixo (nome, situação, números), valores de referência (ex.: a receita base), a versão da ferramenta,
          a terminologia e as decisões técnicas do curso. São FATOS de referência, não regras de redação: nada de
          "toda aula deve incluir...", que faria o mesmo conteúdo se repetir em todas as aulas.
        - Arquivo de dados: se o aluno pratica num arquivo ao longo do curso (planilha, base de dados, extrato),
          descreva-o na ficha (nome, abas e colunas). A plataforma gera esse arquivo e calcula os números dele DEPOIS:
          não cite totais, contagens nem resultados da base na ficha nem nos planos das aulas.
        - "idioma_alvo": em cursos de idiomas, o idioma ensinado (ex.: "en-US", "en-GB", "es", "fr", "it", "ja", "zh");
          null nos demais cursos.
        - "aviso": se o tema pede um aviso geral (ex.: conteúdo educativo, valores ilustrativos, procure um
          profissional), escreva-o aqui, uma vez, em 1 ou 2 frases; a plataforma mostra no curso e as aulas não o
          repetem. Use null se não for necessário. Alertas específicos de risco ficam só nas aulas em que o risco aparece.
        - "capa.prompt_imagem": descrição visual detalhada, em inglês, de uma capa sem texto.
        """;

    /// <summary>A chamada completa do roteiro. Usada pelo handler e pela ferramenta Inspecionar (mesmo pedido).</summary>
    public static ChamadaIa Chamada(
        GeneroDb genero, string pedido, string tituloCanonico, IEnumerable<string> palavrasChave, OpcoesIa opcoes, Guid cursoId) => new()
    {
        Etapa = Etapas.Roteiro,
        Modelo = opcoes.Modelos.Roteiro,
        System = [RegrasGerais, Genero(genero)],
        Mensagem = Mensagem(pedido, tituloCanonico, palavrasChave),
        Schema = Schema,
        // O primeiro roteiro real (24 aulas) usou ~18 mil tokens de saída com esforço "high": margem para temas maiores.
        MaxTokens = opcoes.MaxTokensRoteiro,
        Esforco = opcoes.Esforcos.Roteiro,
        CursoId = cursoId,
        Metadados = new Dictionary<string, string> { ["titulo"] = tituloCanonico },
    };

    public static string Genero(GeneroDb genero) => $"""
        Gênero do curso: {genero.Nome}

        Estilo de imagem do gênero (ponto de partida para a identidade visual): {genero.EstiloImagem}

        Blocos permitidos:
        {string.Join("\n", genero.BlocosPermitidos.Select(b => $"- {b}: {CatalogoBlocos.Descricoes.GetValueOrDefault(b, b)}"))}

        Orientações do gênero para o roteiro:
        {genero.OrientacoesRoteiro}

        Evitar:
        {genero.Evitar}
        """;

    public static string Mensagem(string pedido, string tituloCanonico, IEnumerable<string> palavrasChave) => $"""
        Pedido do aluno: {pedido}
        Título de referência: {tituloCanonico}
        Palavras-chave: {string.Join(", ", palavrasChave)}

        Escreva o roteiro completo.
        """;

    /// <summary>Plano de uma aula (usado nos módulos e na missão final).</summary>
    private const string SchemaAula = """
        {
          "type": "object",
          "additionalProperties": false,
          "required": ["titulo", "formato", "abertura", "objetivo", "conceitos_chave", "blocos_planejados",
                       "exemplos_sugeridos", "imagem_abertura", "visuais", "pratica", "notas_para_redator", "minutos_estimados"],
          "properties": {
            "titulo": { "type": "string", "description": "Só o nome da aula; a plataforma escreve o número." },
            "formato": { "type": "string", "enum": ["cena", "passo_a_passo", "desafio", "mito_verdade", "comparacao", "caso_real", "explicacao"] },
            "abertura": { "type": "string", "description": "Como a aula começa; diferente das aberturas das outras aulas." },
            "objetivo": { "type": "string" },
            "conceitos_chave": { "type": "array", "items": { "type": "string" } },
            "blocos_planejados": { "type": "array", "items": { "type": "string" } },
            "exemplos_sugeridos": { "type": "array", "items": { "type": "string" } },
            "imagem_abertura": { "type": "string", "description": "A cena da imagem larga que abre a aula." },
            "visuais": {
              "type": "array",
              "description": "O que o aluno vê nesta aula, na ordem em que aparece (1 a 3 itens).",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["tipo", "descricao"],
                "properties": {
                  "tipo": { "type": "string", "enum": ["imagem", "diagrama"] },
                  "descricao": { "type": "string" }
                }
              }
            },
            "pratica": { "type": "string", "description": "O que o aluno faz para fixar e o que retoma de aulas anteriores." },
            "notas_para_redator": { "type": "string" },
            "minutos_estimados": { "type": "integer" }
          }
        }
        """;

    /// <summary>
    /// A ordem das propriedades é a ordem em que o modelo escreve: primeiro os fatos (ficha) e a estrutura (módulos e
    /// missão final); só depois título, descrição e objetivos, que assim descrevem o curso que de fato foi planejado.
    /// </summary>
    public static readonly JsonElement Schema = JsonIa.Schema($$"""
        {
          "type": "object",
          "additionalProperties": false,
          "required": ["publico_alvo", "pre_requisitos", "ficha_do_curso", "identidade_visual", "idioma_alvo", "modulos", "missao_final",
                       "objetivos", "titulo", "descricao", "aviso", "capa"],
          "properties": {
            "publico_alvo": { "type": "string" },
            "pre_requisitos": { "type": "array", "items": { "type": "string" } },
            "ficha_do_curso": { "type": "array", "items": { "type": "string" }, "description": "Fatos de referência do curso (personagens, valores, versão, termos); não regras para as aulas." },
            "identidade_visual": {
              "type": "object",
              "additionalProperties": false,
              "required": ["estilo", "personagens"],
              "properties": {
                "estilo": { "type": "string", "description": "Em inglês: técnica, paleta e luz de todas as imagens do curso." },
                "personagens": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["nome", "aparencia"],
                    "properties": {
                      "nome": { "type": "string" },
                      "aparencia": { "type": "string", "description": "Em inglês: como desenhar este personagem, igual em todas as imagens." }
                    }
                  }
                }
              }
            },
            "idioma_alvo": { "type": ["string", "null"], "description": "Só em cursos de idiomas: o idioma ensinado (ex.: en-US). null nos demais." },
            "modulos": {
              "type": "array",
              "description": "As aulas de conteúdo. A missão final não entra aqui: ela tem campo próprio.",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["titulo", "objetivo", "aulas"],
                "properties": {
                  "titulo": { "type": "string", "description": "Só o nome do módulo; a plataforma escreve 'Módulo N'." },
                  "objetivo": { "type": "string" },
                  "aulas": { "type": "array", "items": {{SchemaAula}} }
                }
              }
            },
            "missao_final": {{SchemaAula}},
            "objetivos": { "type": "array", "items": { "type": "string" }, "description": "O que o aluno saberá fazer, de acordo com as aulas planejadas acima." },
            "titulo": { "type": "string", "description": "Título do curso, escrito depois de planejar as aulas; sem numeração nem quantidade de aulas." },
            "descricao": { "type": "string" },
            "aviso": { "type": ["string", "null"], "description": "Aviso geral do curso, uma vez; null se não houver." },
            "capa": {
              "type": "object",
              "additionalProperties": false,
              "required": ["prompt_imagem", "alt"],
              "properties": {
                "prompt_imagem": { "type": "string" },
                "alt": { "type": "string" }
              }
            }
          }
        }
        """);
}
