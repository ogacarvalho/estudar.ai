namespace CourseAi.Geracao.Blocos;

/// <summary>Tipos de bloco de aula. Referência: docs/GERACAO.md §6.</summary>
public static class CatalogoBlocos
{
    /// <summary>Permitidos em todos os gêneros.</summary>
    public static readonly IReadOnlyList<string> Base =
        ["texto", "dica", "alerta", "tabela", "diagrama", "imagem", "resumo", "checklist"];

    /// <summary>Só entram quando o gênero declara em <c>blocos_extras</c>.</summary>
    public static readonly IReadOnlyList<string> Extras =
        ["passo_a_passo", "lista_materiais", "codigo", "formula", "exemplo_resolvido",
         "exercicio", "atalhos", "vocabulario", "dialogo", "pronuncia", "calculadora", "modelo"];

    public static readonly IReadOnlySet<string> Todos = Base.Concat(Extras).ToHashSet();

    /// <summary>
    /// O que cada bloco faz, em uma linha. Vai para o roteiro: quem planeja a aula precisa saber o que cada bloco
    /// oferece ao aluno para escolher os blocos certos (sobretudo os interativos).
    /// </summary>
    public static readonly IReadOnlyDictionary<string, string> Descricoes = new Dictionary<string, string>
    {
        ["texto"] = "texto corrido (explicação, narrativa)",
        ["dica"] = "uma dica curta em destaque",
        ["alerta"] = "um risco real ou erro grave em destaque",
        ["tabela"] = "dados lado a lado, simulações mês a mês, comparações",
        ["diagrama"] = "fluxo, processo, linha do tempo, mapa mental ou gráfico simples, desenhado na tela",
        ["imagem"] = "imagem gerada (o prato, o objeto, a cena, a tela)",
        ["resumo"] = "pontos principais (parte fixa do fim da aula)",
        ["checklist"] = "itens para o aluno marcar enquanto faz",
        ["passo_a_passo"] = "procedimento numerado",
        ["lista_materiais"] = "ingredientes, materiais ou ferramentas com quantidade",
        ["codigo"] = "trecho de código com explicação",
        ["formula"] = "fórmula matemática com leitura por extenso",
        ["exemplo_resolvido"] = "problema resolvido passo a passo",
        ["exercicio"] = "questão de prática (parte fixa do fim da aula)",
        ["atalhos"] = "atalhos de teclado (Windows e Mac)",
        ["vocabulario"] = "termos no idioma estudado com tradução",
        ["dialogo"] = "conversa entre personagens",
        ["pronuncia"] = "como pronunciar palavras do idioma estudado",
        ["calculadora"] = "calculadora interativa: o aluno troca os valores (com os próprios números) e vê o resultado na hora; ótima para simulações (juros, parcelas, preço, metas)",
        ["modelo"] = "modelo pronto para baixar e usar no dia a dia: uma planilha (ex.: orçamento, controle) ou um texto (ex.: roteiro de mensagem, plano, checklist de trabalho)",
    };
}
