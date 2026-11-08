using System.Text.RegularExpressions;

namespace CourseAi.Geracao.Roteiro;

/// <summary>Saída da etapa ROTEIRO. Referência: docs/GERACAO.md §4.</summary>
public sealed record RoteiroCurso(
    string Titulo,
    string Descricao,
    string PublicoAlvo,
    List<string> PreRequisitos,
    List<string> Objetivos,
    CapaRoteiro Capa,
    List<ModuloRoteiro> Modulos,
    // Fatos que todas as aulas respeitam (personagens, valores de referência, versões, termos). Nulo em roteiros antigos.
    List<string>? FichaDoCurso = null);

public sealed record CapaRoteiro(string PromptImagem, string Alt);

public sealed record ModuloRoteiro(string Titulo, string Objetivo, List<AulaRoteiro> Aulas);

public sealed record AulaRoteiro(
    string Titulo,
    string Objetivo,
    List<string> ConceitosChave,
    List<string> BlocosPlanejados,
    List<string> ExemplosSugeridos,
    MidiaRoteiro Midia,
    string NotasParaRedator,
    int MinutosEstimados,
    // cena · passo_a_passo · desafio · mito_verdade · comparacao · caso_real · explicacao. Nulo em roteiros antigos.
    string? Formato = null);

public sealed record MidiaRoteiro(string Tipo, string Descricao);

public static partial class LimitesRoteiro
{
    // Cursos pequenos e médios (decisão de 08/11/2026): o roteiro dimensiona pelo tema, de 3 a 20 aulas.
    public const int MinModulos = 1;
    public const int MaxModulos = 6;
    public const int MinAulasPorModulo = 1;
    public const int MaxAulasPorModulo = 6;
    public const int MinAulas = 3;
    public const int MaxAulas = 20;
    public const int MaxImagens = 6;   // capa à parte; ~US$ 0,01 cada: o aluno precisa ver o que aprende

    /// <summary>
    /// Garante os limites mesmo se o modelo os ignorar: corta módulos/aulas excedentes,
    /// rebaixa imagens além do máximo para diagrama e normaliza a duração.
    /// </summary>
    public static RoteiroCurso Aplicar(RoteiroCurso roteiro)
    {
        if (roteiro.Modulos.Count == 0)
            throw new InvalidOperationException("Roteiro sem módulos.");

        var restantes = MaxAulas;
        var imagens = 0;
        var modulos = new List<ModuloRoteiro>();

        foreach (var modulo in roteiro.Modulos.Take(MaxModulos))
        {
            var aulas = new List<AulaRoteiro>();
            foreach (var aula in modulo.Aulas.Take(Math.Min(MaxAulasPorModulo, restantes)))
            {
                var midia = aula.Midia;
                if (midia.Tipo == "imagem" && ++imagens > MaxImagens)
                    midia = midia with { Tipo = "diagrama" };

                aulas.Add(aula with { Titulo = SemNumeracao(aula.Titulo), Midia = midia, MinutosEstimados = Math.Clamp(aula.MinutosEstimados, 3, 30) });
            }

            if (aulas.Count == 0) break;
            restantes -= aulas.Count;
            modulos.Add(modulo with { Titulo = SemNumeracao(modulo.Titulo), Aulas = aulas });
        }

        return roteiro with { Modulos = modulos };
    }

    /// <summary>A plataforma já numera módulos e aulas: "Módulo 1: Ingredientes" vira "Ingredientes".</summary>
    public static string SemNumeracao(string titulo) => Numeracao().Replace(titulo, "").Trim();

    [GeneratedRegex(@"^\s*(m[óo]dulo|aula)\s*\d+\s*[:.\-–—]\s*", RegexOptions.IgnoreCase)]
    private static partial Regex Numeracao();
}
