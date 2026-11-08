using System.Text.Json;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;

namespace CourseAi.Geracao.Roteiro;

public static class PromptRoteiro
{
    public const string RegrasGerais = """
        Você é um designer instrucional sênior. Sua tarefa é escrever o ROTEIRO completo de um curso online
        em português do Brasil. O roteiro será executado depois, aula por aula, por um redator mais simples:
        quanto mais claro e específico o plano de cada aula, melhor será o curso.

        Proposta da plataforma: cursos de imersão, do básico ao intermediário, que dão ao aluno uma base sólida
        e prática no tema, de forma acolhedora.

        Regras fixas:
        - Tamanho proporcional ao tema: de 3 a 20 aulas no total, em 1 a 6 módulos (1 a 6 aulas por módulo).
          Um tema pontual (uma receita, uma técnica, um recurso de uma ferramenta) pede 3 a 6 aulas, às vezes num
          único módulo; um tema amplo pede mais. Nunca encha o curso: cada aula precisa ensinar algo novo e útil.
        - Progressão do simples ao complexo. Nenhuma aula repete o conteúdo de outra.
        - Se o pedido citar um contexto específico (setor, país, público), o curso inteiro deve ser específico
          desse contexto.
        - "blocos_planejados" só pode usar os blocos permitidos informados abaixo.
        - "midia.tipo": "diagrama" para processos, fluxos, hierarquias e comparações; "imagem" quando uma foto
          ou ilustração realmente ajuda a entender; "nenhuma" no resto. No máximo 6 aulas com "imagem".
        - "notas_para_redator": diga o tom, os exemplos a usar, as armadilhas e o que NÃO repetir das aulas
          anteriores. O redator não conhece o resto do curso além deste roteiro.
        - "minutos_estimados": tempo realista de estudo da aula (leitura + prática), entre 5 e 30.
        - "capa.prompt_imagem": descrição visual detalhada, em inglês, de uma capa sem texto.
        - Títulos curtos e claros. "descricao": 2 a 3 frases que convençam o aluno a começar.
        - "ficha_do_curso": os fatos que TODAS as aulas devem respeitar, para o curso ser coerente do início ao fim.
          Quando ajudar o tema, crie 1 ou 2 personagens ou cenários fixos (nome, situação e números) e reutilize-os
          nos exemplos de várias aulas. Inclua também valores e medidas de referência (ex.: a receita base, a renda do
          personagem), a versão ou edição da ferramenta usada, a terminologia adotada e decisões técnicas do curso.
          Itens curtos e objetivos, de 5 a 15. Os planos das aulas devem usar exatamente esses fatos.
        - Alertas de segurança e avisos legais entram só nas aulas em que o risco aparece, nunca em todas.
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
                      "required": ["titulo", "objetivo", "conceitos_chave", "blocos_planejados",
                                   "exemplos_sugeridos", "midia", "notas_para_redator", "minutos_estimados"],
                      "properties": {
                        "titulo": { "type": "string" },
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
