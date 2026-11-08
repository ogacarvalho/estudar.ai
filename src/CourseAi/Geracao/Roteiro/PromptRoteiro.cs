using System.Text.Json;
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
        - Progressão do simples ao complexo, sem repetir conteúdo entre aulas. A última aula é uma missão ou um
          pequeno projeto que junta o curso.
        - Se o pedido citar um contexto (setor, país, público), o curso inteiro é desse contexto.
        - "titulo": curto e atraente, promete um resultado concreto, sem exagero nem clickbait, e sem citar o número
          de aulas. Títulos de módulos e aulas sem numeração (a plataforma já numera).
          "descricao": 2 frases: o que o aluno vai conseguir fazer e por que vale a pena.
        - Títulos das aulas: um resultado ou uma curiosidade (ex.: "Passe pela imigração em 60 segundos"),
          nunca rótulos genéricos (ex.: "Controle de imigração").
        - "formato" de cada aula, variando ao longo do curso (evite o mesmo formato em aulas seguidas):
          cena (situação narrada ou diálogo), passo_a_passo, desafio (um problema que o aluno resolve),
          mito_verdade, comparacao, caso_real, explicacao.
        - "objetivo": uma frase que começa com um verbo de ação. "conceitos_chave": no máximo 4.
          "exemplos_sugeridos": no máximo 2, concretos.
        - "notas_para_redator": até 50 palavras: a ideia central, o momento "aha" (curiosidade, erro comum ou
          contraste) e o gancho para a próxima aula. Não repita o que já está na ficha.
        - "blocos_planejados": 2 a 4 blocos, só entre os permitidos, escolhidos para servir ao formato.
        - "midia.tipo": o aluno precisa VER o que aprende. Use "imagem" quando ver faz diferença (o prato pronto,
          o objeto, a cena, a tela, o resultado), em até metade das aulas e no máximo 6 no curso; "diagrama" para
          processos, fluxos e comparações; "nenhuma" só quando nada visual ajudar.
        - "minutos_estimados": tempo realista de estudo, entre 5 e 15.
        - "ficha_do_curso": 5 a 10 itens curtos com os fatos que TODAS as aulas respeitam: o personagem ou cenário
          fixo (nome, situação, números), valores de referência (ex.: a receita base), a versão da ferramenta,
          a terminologia e as decisões técnicas do curso.
        - Alertas de segurança e avisos legais só nas aulas em que o risco aparece.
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

        Blocos permitidos: {string.Join(", ", genero.BlocosPermitidos)}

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

    public static readonly JsonElement Schema = JsonIa.Schema("""
        {
          "type": "object",
          "additionalProperties": false,
          "required": ["titulo", "descricao", "publico_alvo", "pre_requisitos", "objetivos", "ficha_do_curso", "capa", "modulos"],
          "properties": {
            "titulo": { "type": "string" },
            "descricao": { "type": "string" },
            "publico_alvo": { "type": "string" },
            "pre_requisitos": { "type": "array", "items": { "type": "string" } },
            "objetivos": { "type": "array", "items": { "type": "string" } },
            "ficha_do_curso": { "type": "array", "items": { "type": "string" } },
            "capa": {
              "type": "object",
              "additionalProperties": false,
              "required": ["prompt_imagem", "alt"],
              "properties": {
                "prompt_imagem": { "type": "string" },
                "alt": { "type": "string" }
              }
            },
            "modulos": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["titulo", "objetivo", "aulas"],
                "properties": {
                  "titulo": { "type": "string" },
                  "objetivo": { "type": "string" },
                  "aulas": {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": ["titulo", "formato", "objetivo", "conceitos_chave", "blocos_planejados",
                                   "exemplos_sugeridos", "midia", "notas_para_redator", "minutos_estimados"],
                      "properties": {
                        "titulo": { "type": "string" },
                        "formato": { "type": "string", "enum": ["cena", "passo_a_passo", "desafio", "mito_verdade", "comparacao", "caso_real", "explicacao"] },
                        "objetivo": { "type": "string" },
                        "conceitos_chave": { "type": "array", "items": { "type": "string" } },
                        "blocos_planejados": { "type": "array", "items": { "type": "string" } },
                        "exemplos_sugeridos": { "type": "array", "items": { "type": "string" } },
                        "midia": {
                          "type": "object",
                          "additionalProperties": false,
                          "required": ["tipo", "descricao"],
                          "properties": {
                            "tipo": { "type": "string", "enum": ["nenhuma", "diagrama", "imagem"] },
                            "descricao": { "type": "string" }
                          }
                        },
                        "notas_para_redator": { "type": "string" },
                        "minutos_estimados": { "type": "integer" }
                      }
                    }
                  }
                }
              }
            }
          }
        }
        """);
}
