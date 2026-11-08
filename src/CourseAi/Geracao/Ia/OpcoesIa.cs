namespace CourseAi.Geracao.Ia;

/// <summary>Seção "Ia" do appsettings. Modelos, preços e limites ficam em configuração, não no código.</summary>
public sealed class OpcoesIa
{
    public const string Secao = "Ia";

    /// <summary>
    /// <c>auto</c> (padrão): usa Claude se houver chave, senão o simulado.
    /// <c>claude</c>: exige chave. <c>simulado</c>: nunca chama a API (custo zero, conteúdo de exemplo).
    /// </summary>
    public string Provedor { get; set; } = "auto";

    /// <summary>Chave da API. Prefira user-secrets ou a variável de ambiente ANTHROPIC_API_KEY.</summary>
    public string? ChaveApi { get; set; }

    public ModelosIa Modelos { get; set; } = new();
    public EsforcosIa Esforcos { get; set; } = new();
    public int MaxTokensRoteiro { get; set; } = 32000;
    public Dictionary<string, PrecoModelo> Precos { get; set; } = new();

    /// <summary>Custo máximo previsto por etapa (US$). A etapa só roda se couber no saldo do curso.</summary>
    public Dictionary<string, decimal> EstimativaPorEtapa { get; set; } = new();

    public decimal LimiarSimilaridade { get; set; } = 0.35m;
    public int CursosPorMes { get; set; } = 5;
    public decimal OrcamentoPorCurso { get; set; } = 1.00m;

    /// <summary>Dúvidas ao professor por dia, por plano (admin não tem limite). Plano ausente = 0.</summary>
    public Dictionary<string, int> DuvidasPorDia { get; set; } = new() { ["free"] = 10, ["assinante"] = 40 };
}

public sealed class ModelosIa
{
    public string Triagem { get; set; } = "claude-haiku-5-5";
    public string Roteiro { get; set; } = "claude-opus-5-5";
    public string Aula { get; set; } = "claude-haiku-5-5";
    public string Revisao { get; set; } = "claude-haiku-5-5";
    public string Professor { get; set; } = "claude-haiku-5-5";
    public string Locutor { get; set; } = "claude-haiku-5-5";
}

/// <summary>Esforço por etapa (<c>low</c>, <c>medium</c>, <c>high</c>, <c>max</c>): mais esforço = mais raciocínio e mais custo.</summary>
public sealed class EsforcosIa
{
    public string Triagem { get; set; } = "low";
    public string Roteiro { get; set; } = "high";
    public string Aula { get; set; } = "low";
    public string Revisao { get; set; } = "medium";
    public string Professor { get; set; } = "low";
    public string Locutor { get; set; } = "low";
}

/// <summary>Preço em US$ por milhão de tokens.</summary>
public sealed class PrecoModelo
{
    public decimal Entrada { get; set; }
    public decimal Saida { get; set; }
    public decimal CacheLeitura { get; set; }

    /// <summary>Escrita de cache (TTL 5 min) custa 1,25× a entrada.</summary>
    public decimal CacheEscrita => Entrada * 1.25m;
}
