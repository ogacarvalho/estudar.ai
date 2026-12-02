using System.Text.Json;

namespace CourseAi.Geracao.Ia;

/// <summary>
/// Sobrescrita da configuração de IA para um curso (coluna <c>curso.config_ia</c>), usada nos experimentos de
/// qualidade. Campos nulos mantêm o valor do appsettings.
/// </summary>
public sealed record ConfigIaCurso(
    string? Rotulo = null,
    string? ModeloRoteiro = null, string? EsforcoRoteiro = null,
    string? ModeloAula = null, string? EsforcoAula = null,
    int? AulasIniciais = null)
{
    public static ConfigIaCurso? Ler(string? json) =>
        string.IsNullOrWhiteSpace(json) ? null : JsonSerializer.Deserialize<ConfigIaCurso>(json, JsonIa.Opcoes);

    public string Escrever() => JsonSerializer.Serialize(this, JsonIa.Opcoes);
}

public static class OpcoesIaExtensoes
{
    /// <summary>Cópia das opções com a sobrescrita do curso aplicada (sem alterar as opções globais).</summary>
    public static OpcoesIa Com(this OpcoesIa o, ConfigIaCurso? c) => c is null ? o : new OpcoesIa
    {
        Provedor = o.Provedor, ChaveApi = o.ChaveApi, MaxTokensRoteiro = o.MaxTokensRoteiro, Precos = o.Precos,
        EstimativaPorEtapa = o.EstimativaPorEtapa, LimiarSimilaridade = o.LimiarSimilaridade,
        CursosPorMes = o.CursosPorMes, OrcamentoPorCurso = o.OrcamentoPorCurso, DuvidasPorDia = o.DuvidasPorDia,
        Modelos = new ModelosIa
        {
            Triagem = o.Modelos.Triagem,
            Roteiro = c.ModeloRoteiro ?? o.Modelos.Roteiro,
            Aula = c.ModeloAula ?? o.Modelos.Aula,
            Revisao = o.Modelos.Revisao,
            Professor = o.Modelos.Professor,
            Locutor = o.Modelos.Locutor,
        },
        Esforcos = new EsforcosIa
        {
            Triagem = o.Esforcos.Triagem,
            Roteiro = c.EsforcoRoteiro ?? o.Esforcos.Roteiro,
            Aula = c.EsforcoAula ?? o.Esforcos.Aula,
            Revisao = o.Esforcos.Revisao,
            Professor = o.Esforcos.Professor,
            Locutor = o.Esforcos.Locutor,
        },
    };
}
