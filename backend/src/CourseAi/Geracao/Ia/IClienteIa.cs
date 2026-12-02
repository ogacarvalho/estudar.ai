using System.Text.Json;

namespace CourseAi.Geracao.Ia;

public static class Etapas
{
    public const string Triagem = "triagem";
    public const string JuizSimilaridade = "juiz_similaridade";
    public const string Roteiro = "roteiro";
    public const string Aula = "aula";
    public const string Revisao = "revisao";
    public const string Imagem = "imagem";
    public const string Professor = "professor";
    public const string Locutor = "locutor";
    public const string ArquivoPratica = "arquivo_pratica";

    /// <summary>Etapa gravada em <c>uso_ia.etapa</c> (o juiz conta como triagem; a base de prática, como roteiro).</summary>
    public static string ParaRegistro(string etapa) => etapa switch
    {
        JuizSimilaridade => Triagem,
        ArquivoPratica => Roteiro,
        _ => etapa,
    };
}

/// <summary>Uma chamada de IA que devolve JSON validado por schema (saída estruturada).</summary>
public sealed record ChamadaIa
{
    public required string Etapa { get; init; }
    public required string Modelo { get; init; }

    /// <summary>Blocos de system. Todos são marcados para cache: coloque aqui só conteúdo estável.</summary>
    public required IReadOnlyList<string> System { get; init; }

    /// <summary>Mensagem do usuário: a parte variável da chamada.</summary>
    public required string Mensagem { get; init; }

    public required JsonElement Schema { get; init; }
    public int MaxTokens { get; init; } = 8000;

    /// <summary><c>low</c>, <c>medium</c>, <c>high</c>, <c>xhigh</c> ou <c>max</c>.</summary>
    public string Esforco { get; init; } = "medium";

    /// <summary>Curso e aula a que a chamada pertence (registro para a ferramenta Inspecionar).</summary>
    public Guid? CursoId { get; init; }
    public Guid? AulaId { get; init; }

    /// <summary>Dados auxiliares usados só pelo cliente simulado para montar um exemplo coerente.</summary>
    public IReadOnlyDictionary<string, string> Metadados { get; init; } = new Dictionary<string, string>();
}

public sealed record RespostaIa
{
    public required JsonElement Json { get; init; }
    public required string Modelo { get; init; }
    public long TokensEntrada { get; init; }
    public long TokensSaida { get; init; }
    public long TokensCacheLeitura { get; init; }
    public long TokensCacheEscrita { get; init; }
    public int DuracaoMs { get; init; }

    /// <summary>Id em <c>chamada_ia</c>, quando a chamada foi registrada.</summary>
    public Guid? RegistroId { get; init; }
}

/// <summary>Falha da IA que não adianta repetir (recusa, saída truncada, JSON inválido).</summary>
public sealed class ErroIaException(string mensagem, bool permanente = false) : Exception(mensagem)
{
    public bool Permanente { get; } = permanente;

    /// <summary>A API recusou o schema de saída por ser complexo demais (gramática compilada grande demais).</summary>
    public bool SchemaGrandeDemais { get; init; }
}

public interface IClienteIa
{
    string Nome { get; }
    Task<RespostaIa> GerarJson(ChamadaIa chamada, CancellationToken ct);
}
