using System.Text.Json;
using CourseAi.Geracao.Ia;

namespace CourseAi.Geracao.ArquivoPratica;

/// <summary>
/// O designer da base (PRODUTO.md §6.8): com o roteiro pronto, descreve as abas e colunas do arquivo de prática. Papel
/// próprio porque o schema do roteiro já está no limite das saídas estruturadas; só roda em cursos que pedem arquivo.
/// O código gera os dados e calcula os fatos a partir desta descrição.
/// </summary>
public static class PromptArquivoPratica
{
    public const string Regras = """
        Você monta a base de dados de prática de um curso online. O roteiro abaixo já está pronto. Se o aluno pratica
        num arquivo de dados ao longo do curso (planilha, base, extrato), descreva as abas e colunas desse arquivo para
        que TODAS as aulas consigam usá-lo: use o nome do arquivo da ficha (sem extensão) e cada coluna citada na
        ficha ou nos planos existe, com o mesmo nome e o tipo certo. Se o curso não pratica num arquivo de dados
        (ex.: um curso de edição de imagens), devolva "nome" vazio e "abas" vazia.

        - Dados realistas para o cenário do curso (Brasil, valores em reais), sem nomes de pessoas reais nem marcas.
        - Quantidade de linhas proporcional ao que as aulas pedem (ex.: 200 vendas num mês; 15 produtos num cadastro).
        - Valor que depende de outras colunas (ex.: Total = Quantidade × Preço) é sempre "calculada", nunca um número
          sorteado (não bateria com as outras colunas). Calculadas são as colunas que o aluno CRIA nas aulas: não vão
          para o arquivo, mas os totais delas ficam disponíveis às aulas. A expressão pode usar colunas do cadastro que
          a linha referencia, com o nome da aba: [Quantidade] * [Produtos.Preço unitário].
          Se alguma aula soma ou resume um valor que não está no arquivo (faturamento, total por vendedor), crie a
          calculada dele: sem ela, esse número não existe para as aulas.
        - Aba de cadastro (ex.: Produtos): números (preço, estoque) são "moeda", "inteiro" ou "decimal" com mínimo e
          máximo, cada linha recebe o seu; textos são "lista" com exatamente um valor por linha, na mesma ordem em todas
          as colunas, preenche uma linha por valor (ex.: Produto ["Cadeira", "Mesa"] e Categoria ["Mobiliário",
          "Mobiliário"] formam pares). Valores repetidos ficam para colunas de sorteio (ex.: Região numa aba de vendas).
        - Uma aba de cadastro (ex.: Produtos com Código) pode ser usada por outra (ex.: Vendas com uma coluna
          "referencia" a Produtos.Código), para as aulas de busca entre abas funcionarem.
        - Numa aba que usa um cadastro, dado que pertence ao cadastro (nome do produto, categoria, preço de tabela) ou
          fica só no cadastro (o aluno busca com uma fórmula de busca) ou entra como "referencia" à coluna do cadastro: as
          referências à mesma aba numa linha vêm do mesmo registro. Nunca como "lista" ou "moeda" na aba que usa o
          cadastro: sairia sorteado e não bateria com o código.
        - Preço que depende do item (produto, serviço) mora num cadastro desses itens (Código, Nome, Preço): a aba de
          vendas referencia o Código e calcula com [Itens.Preço]. Preço sorteado em cada venda faria o mesmo produto
          custar valores diferentes a cada linha.
        - Tipos: lista (valores possíveis), inteiro/decimal/moeda (mínimo e máximo), data (início e fim, AAAA-MM-DD),
          sequencia (primeiro número, para códigos), referencia (Aba.Coluna), calculada (expressão com colunas entre
          colchetes e + - * /).
        - "soma": se somar a coluna dá um número com sentido no cenário. Sim para valores e quantidades de cada linha
          (Valor da venda, Quantidade, Custo); não para valores por unidade ou medidas (Preço unitário, Idade, Nota,
          Percentual, Estoque mínimo) e para colunas que não são números.
        """;

    public static ChamadaIa Chamada(Guid cursoId, string roteiroJson, OpcoesIa opcoes) => new()
    {
        Etapa = Etapas.ArquivoPratica,
        Modelo = opcoes.Modelos.Roteiro,
        System = [Regras],
        Mensagem = $"""
            Roteiro do curso (JSON):
            {roteiroJson}

            Descreva a base de prática (ou devolva vazio se o curso não usa uma).
            """,
        Schema = Schema,
        MaxTokens = 4000,
        Esforco = "low",
        CursoId = cursoId,
    };

    public static readonly JsonElement Schema = JsonIa.Schema("""
        {
          "type": "object",
          "additionalProperties": false,
          "required": ["nome", "descricao", "abas"],
          "properties": {
            "nome": { "type": "string", "description": "Nome do arquivo, sem extensão (o da ficha, ex.: Vendas_Marco); vazio se não houver base." },
            "descricao": { "type": "string", "description": "Uma frase para o aluno: o que é a base no cenário do curso." },
            "abas": {
              "type": "array",
              "description": "1 a 4 abas; vazia se o curso não usa base.",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["nome", "linhas", "colunas"],
                "properties": {
                  "nome": { "type": "string" },
                  "linhas": { "type": "integer", "description": "Linhas de dados (1 a 500)." },
                  "colunas": {
                    "type": "array",
                    "description": "Até 12 colunas, na ordem do arquivo.",
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": ["nome", "tipo", "parametros", "soma"],
                      "properties": {
                        "nome": { "type": "string" },
                        "tipo": { "type": "string", "enum": ["lista", "inteiro", "decimal", "moeda", "data", "sequencia", "referencia", "calculada"] },
                        "parametros": { "type": "array", "items": { "type": "string" },
                          "description": "lista: os valores possíveis; inteiro/decimal/moeda: [mínimo, máximo]; data: [início, fim]; sequencia: [primeiro número]; referencia: [Aba.Coluna]; calculada: [expressão]." },
                        "soma": { "type": "boolean", "description": "Somar esta coluna faz sentido (valor de cada venda: sim; preço unitário, idade, nota: não)." }
                      }
                    }
                  }
                }
              }
            }
          }
        }
        """);

    /// <summary>A descrição da base (sem fatos: o código os calcula depois).</summary>
    public static ArquivoPraticaRoteiro Ler(JsonElement resposta) => JsonIa.Ler<ArquivoPraticaRoteiro>(resposta);
}
