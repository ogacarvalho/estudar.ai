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
         "exercicio", "atalhos", "vocabulario", "dialogo", "pronuncia"];

    public static readonly IReadOnlySet<string> Todos = Base.Concat(Extras).ToHashSet();
}
