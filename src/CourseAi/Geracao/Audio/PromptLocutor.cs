using System.Text.Json;
using CourseAi.Geracao.Ia;

namespace CourseAi.Geracao.Audio;

/// <summary>Um trecho do roteiro falado: o bloco de origem (-1 = título) e o texto que a voz lê.</summary>
public sealed record TrechoFalado(int Bloco, string Texto);

/// <summary>
/// O locutor (PRODUTO.md §6.6): reescreve a aula para ser OUVIDA. A voz sintética lê exatamente o que recebe, então
/// números, siglas, símbolos, código e tabelas precisam chegar escritos como se fala. Papel próprio, separado do
/// redator (que escreve para a tela), sem regras de texto no código.
/// </summary>
public static class PromptLocutor
{
    public const string Regras = """
        Você é o locutor de um curso online. Recebe uma aula escrita para a tela (em blocos) e escreve o roteiro
        falado dela, que uma voz sintética vai ler palavra por palavra. Português do Brasil.

        Fidelidade: o mesmo conteúdo, na mesma ordem, com o mesmo tom. Não acrescente ideias, não corte ideias, não
        comente a aula. Só muda a FORMA, para soar natural em voz alta.

        Escreva tudo como se fala:
        - Números, valores, datas, horas, porcentagens, frações e unidades por extenso:
          "R$ 1.850,90" → "mil oitocentos e cinquenta reais e noventa centavos"; "12%" → "doze por cento";
          "3x" → "três vezes"; "1º" → "primeiro"; "10/05" → "dez de maio"; "2 kg" → "dois quilos".
        - Siglas: escreva como as pessoas falam: as soletradas letra por letra ("FGTS" → "efe gê tê esse") e as
          faladas como palavra ficam como palavra ("Pix", "Procon").
        - Símbolos (→, +, =, /, &, *, #) viram palavras; nada de markdown, emojis, parênteses longos ou listas com
          marcadores: transforme listas em frases.
        - Código: diga o que ele faz, sem ler os símbolos; diga que o código está na tela.
        - Tabela: diga o que ela mostra e os números que importam, sem ler célula por célula; diga que a tabela está
          na tela.
        - Fórmula: a leitura natural, depois o que ela significa.
        - Calculadora e modelo para baixar: em uma frase, diga o que são e convide o aluno a usar na tela.
        - Diagrama e imagem: a legenda, dita de forma natural.
        - Atividade prática: leia o enunciado e, se houver, as alternativas ("a primeira…, a segunda…"); nunca diga a
          resposta.
        - Resumo: os pontos em frases corridas, e o gancho no fim.
        - Palavras de outro idioma (termos técnicos, nomes estrangeiros e, em cursos de idiomas, palavras, frases e
          falas no idioma estudado): a voz é brasileira e lê tudo com as regras do português. Escreva cada uma como
          um brasileiro escreveria para ela soar como no idioma original, com a ortografia do português:
          "Hello, how are you?" → "Rélou, ráu ár iú?"; "feedback" → "fídbéc"; "Guten Morgen" → "Gúten Mórguen";
          "¿Cuánto cuesta?" → "Cuánto cuésta?". Quando o item do bloco já traz "leitura", use exatamente a leitura.
          Palavras estrangeiras que a voz já leria certo (ex.: "Pix", "show") ficam como estão.

        Formato: uma lista de trechos na ordem da aula. Cada trecho tem 1 a 3 frases (até uns 300 caracteres) e diz de
        qual bloco veio: copie o campo "bloco" que o bloco de origem traz (-1 para o título, que é o primeiro trecho).
        Nunca conte posições: alguns blocos (como a imagem de abertura, sem legenda) não geram fala, e o número de
        cada bloco continua sendo o que ele traz. Todo bloco com conteúdo gera pelo menos um trecho.
        """;

    /// <summary>
    /// Os blocos da aula, cada um com o próprio índice escrito no campo "bloco". O modelo copia o número em vez de
    /// contar posições: contando, ele pulava os blocos sem fala (a imagem de abertura) e atrasava o foco da narração.
    /// </summary>
    public static string BlocosNumerados(JsonElement blocos)
    {
        var lista = new System.Text.Json.Nodes.JsonArray();
        var indice = 0;
        foreach (var bloco in blocos.EnumerateArray())
        {
            var numerado = new System.Text.Json.Nodes.JsonObject { ["bloco"] = indice++ };
            foreach (var campo in bloco.EnumerateObject())
                if (campo.Name != "bloco") numerado[campo.Name] = System.Text.Json.Nodes.JsonNode.Parse(campo.Value.GetRawText());
            lista.Add(numerado);
        }
        return lista.ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
    }

    public static ChamadaIa Chamada(
        Guid cursoId, Guid aulaId, string titulo, string conteudoJson, string? idiomaAlvo, OpcoesIa opcoes) => new()
    {
        Etapa = Etapas.Locutor,
        Modelo = opcoes.Modelos.Locutor,
        System = idiomaAlvo is null ? [Regras] : [Regras, $"Curso de idiomas. Idioma estudado: {idiomaAlvo}."],
        Mensagem = $"""
            Título da aula (bloco -1): {titulo}

            Blocos da aula, na ordem (cada um traz o próprio número no campo "bloco"):
            {conteudoJson}

            Escreva o roteiro falado.
            """,
        Schema = Schema,
        MaxTokens = 10000,
        Esforco = opcoes.Esforcos.Locutor,
        CursoId = cursoId,
        AulaId = aulaId,
        Metadados = new Dictionary<string, string> { ["titulo"] = titulo },
    };

    public static readonly JsonElement Schema = JsonIa.Schema("""
        {
          "type": "object",
          "additionalProperties": false,
          "required": ["trechos"],
          "properties": {
            "trechos": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["bloco", "texto"],
                "properties": {
                  "bloco": { "type": "integer", "description": "O campo \"bloco\" do bloco de origem, copiado; -1 para o título." },
                  "texto": { "type": "string", "description": "O que a voz vai ler, escrito como se fala (palavras estrangeiras já reescritas para a voz brasileira)." }
                }
              }
            }
          }
        }
        """);

    /// <summary>Lê a resposta do locutor. Trechos vazios saem; o bloco fica dentro do intervalo da aula.</summary>
    public static IReadOnlyList<TrechoFalado> Ler(JsonElement resposta, int totalBlocos)
    {
        var trechos = new List<TrechoFalado>();
        foreach (var t in resposta.GetProperty("trechos").EnumerateArray())
        {
            var texto = t.GetProperty("texto").GetString()?.Trim();
            if (string.IsNullOrEmpty(texto)) continue;
            var bloco = Math.Clamp(t.GetProperty("bloco").GetInt32(), -1, totalBlocos - 1);
            trechos.Add(new TrechoFalado(bloco, texto));
        }
        return trechos;
    }
}
