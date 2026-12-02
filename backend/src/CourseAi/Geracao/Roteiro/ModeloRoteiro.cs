using CourseAi.Geracao.ArquivoPratica;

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
    // Idioma ensinado em cursos de idiomas (ex.: "en-US"). O áudio usa uma voz só; o estrangeiro chega reescrito ("leitura").
    string? IdiomaAlvo = null,
    // Aula de fechamento com campo próprio: a estrutura garante que todo curso termina com uma missão.
    AulaRoteiro? MissaoFinal = null,
    // Estilo das ilustrações e aparência dos personagens: todas as imagens do curso parecem do mesmo livro. Nulo em antigos.
    IdentidadeVisual? IdentidadeVisual = null,
    // Arquivo de dados em que o aluno pratica: a base descrita pelo designer da base (PromptArquivoPratica, papel
    // próprio, só em gêneros com arquivo_pratica) + os "fatos" calculados dos dados gerados, que as aulas usam.
    // Não faz parte do schema do roteiro (que está no limite das saídas estruturadas). Nulo sem arquivo.
    ArquivoPraticaRoteiro? ArquivoPratica = null);

/// <summary>Identidade das ilustrações do curso (em inglês, vai direto para o gerador de imagem).</summary>
public sealed record IdentidadeVisual(string Estilo, List<PersonagemVisual> Personagens);

public sealed record PersonagemVisual(string Nome, string Aparencia);

public sealed record CapaRoteiro(string PromptImagem, string Alt);

public sealed record ModuloRoteiro(string Titulo, string Objetivo, List<AulaRoteiro> Aulas);

public sealed record AulaRoteiro(
    string Titulo,
    string Objetivo,
    List<string> ConceitosChave,
    List<string> BlocosPlanejados,
    List<string> ExemplosSugeridos,
    // Roteiros antigos: uma mídia só por aula. Os novos usam "Visuais" (ver VisuaisPlanejados).
    MidiaRoteiro? Midia,
    string NotasParaRedator,
    int MinutosEstimados,
    // cena · passo_a_passo · desafio · mito_verdade · comparacao · caso_real · explicacao. Nulo em roteiros antigos.
    string? Formato = null,
    // Como a aula começa, planejado pelo roteiro (que vê o curso inteiro) para as aberturas variarem. Nulo em antigos.
    string? Abertura = null,
    // O que o aluno faz para fixar: a prática desta aula e o que ela retoma de aulas anteriores (prática espaçada).
    string? Pratica = null,
    // O que o aluno precisa ver na aula, na ordem: imagens e diagramas (desde 08/11/2026). Nulo em roteiros antigos.
    List<MidiaRoteiro>? Visuais = null,
    // A imagem larga que abre a aula, como a capa de um capítulo (desde 08/11/2026). Nulo em roteiros antigos.
    string? ImagemAbertura = null)
{
    /// <summary>Imagens e diagramas planejados, nos roteiros novos (Visuais) e nos antigos (Midia).</summary>
    public IReadOnlyList<MidiaRoteiro> VisuaisPlanejados =>
        Visuais ?? (Midia is { Tipo: "imagem" or "diagrama" } m ? [m] : []);
}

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
    // Imagens dos "visuais" (a capa do curso e a imagem de abertura de cada aula ficam à parte); ~US$ 0,01 cada.
    public const int MaxImagens = 8;
    public const int MaxImagensPorAula = 2;
    public const int MaxVisuaisPorAula = 3;

    /// <summary>
    /// Imagens além do teto (por aula e no curso) viram diagrama: o aluno continua tendo um visual, sem custo.
    /// Roteiros antigos (uma mídia só) passam para a lista de visuais.
    /// </summary>
    private static AulaRoteiro LimitarVisuais(AulaRoteiro aula, ref int imagensNoCurso)
    {
        var visuais = new List<MidiaRoteiro>();
        var imagensNaAula = 0;
        foreach (var v in aula.VisuaisPlanejados.Take(MaxVisuaisPorAula))
        {
            var imagem = v.Tipo == "imagem" && imagensNaAula < MaxImagensPorAula && imagensNoCurso < MaxImagens;
            if (imagem) { imagensNaAula++; imagensNoCurso++; }
            visuais.Add(v.Tipo == "imagem" && !imagem ? v with { Tipo = "diagrama" } : v);
        }
        return aula with { Visuais = visuais, Midia = null };
    }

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
                aulas.Add(LimitarVisuais(aula, ref imagens) with { MinutosEstimados = Math.Clamp(aula.MinutosEstimados, 3, 30) });

            if (aulas.Count == 0) break;
            restantes -= aulas.Count;
            modulos.Add(modulo with { Aulas = aulas });
        }

        // Missão final: parte fixa do curso, sempre a última aula (no último módulo, ou num módulo próprio se ele estiver cheio).
        if (roteiro.MissaoFinal is { } missao)
        {
            var aulaMissao = LimitarVisuais(missao, ref imagens) with { MinutosEstimados = Math.Clamp(missao.MinutosEstimados, 3, 30) };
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
