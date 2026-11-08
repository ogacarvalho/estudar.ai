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
    List<string>? FichaDoCurso = null,
    // Aviso único do curso (ex.: conteúdo educativo, valores ilustrativos), mostrado pela plataforma. Nulo se não houver.
    string? Aviso = null,
    // Idioma ensinado em cursos de idiomas (ex.: "en-US"); a narração usa a voz desse idioma no conteúdo estrangeiro.
    string? IdiomaAlvo = null,
    // Aula de fechamento com campo próprio: a estrutura garante que todo curso termina com uma missão.
    AulaRoteiro? MissaoFinal = null);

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
    string? Formato = null,
    // Como a aula começa, planejado pelo roteiro (que vê o curso inteiro) para as aberturas variarem. Nulo em antigos.
    string? Abertura = null,
    // O que o aluno faz para fixar: a prática desta aula e o que ela retoma de aulas anteriores (prática espaçada).
    string? Pratica = null);

public sealed record MidiaRoteiro(string Tipo, string Descricao);

public static class LimitesRoteiro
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

        // A missão final ocupa uma das vagas do total de aulas.
        var restantes = MaxAulas - (roteiro.MissaoFinal is null ? 0 : 1);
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

                aulas.Add(aula with { Midia = midia, MinutosEstimados = Math.Clamp(aula.MinutosEstimados, 3, 30) });
            }

            if (aulas.Count == 0) break;
            restantes -= aulas.Count;
            modulos.Add(modulo with { Aulas = aulas });
        }

        // Missão final: parte fixa do curso, sempre a última aula (no último módulo, ou num módulo próprio se ele estiver cheio).
        if (roteiro.MissaoFinal is { } missao)
        {
            var aulaMissao = missao with { MinutosEstimados = Math.Clamp(missao.MinutosEstimados, 3, 30) };
            if (aulaMissao.Midia.Tipo == "imagem" && ++imagens > MaxImagens) aulaMissao = aulaMissao with { Midia = aulaMissao.Midia with { Tipo = "diagrama" } };
            var ultimo = modulos[^1];
            if (ultimo.Aulas.Count < MaxAulasPorModulo || modulos.Count >= MaxModulos)
                modulos[^1] = ultimo with { Aulas = [.. ultimo.Aulas, aulaMissao] };
            else
                modulos.Add(new ModuloRoteiro(missao.Titulo, missao.Objetivo, [aulaMissao]));
        }

        // A missão passa a existir só dentro dos módulos (o redator vê o roteiro salvo: nada duplicado).
        return roteiro with { Modulos = modulos, MissaoFinal = null };
    }
}
