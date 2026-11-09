using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using CourseAi.Infra.Armazenamento;
using CourseAi.Infra.Tts;
using Dapper;
using Npgsql;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace CourseAi.Infra.Pdf;

/// <summary>
/// PDF do curso completo, com a identidade do curso: a cor vem da capa (<see cref="PaletaCurso"/>), as imagens são as
/// do curso e os diagramas são desenhados como no site. Estrutura de livro: capa, sobre o curso, sumário, abertura de
/// cada módulo, aulas (cada uma em página nova), gabarito no fim de cada módulo e contracapa.
/// </summary>
public sealed class GeradorPdfCurso(
    NpgsqlDataSource dataSource, RepositorioArquivos arquivos, Ffmpeg ffmpeg, DesenhistaMermaid mermaid, ILogger<GeradorPdfCurso> logger)
{
    static GeradorPdfCurso() => EstiloPdf.GarantirLicenca();

    // A4 em pontos; a área útil das páginas de aula é a largura menos as margens.
    private const float Largura = 595.28f;
    private const float Margem = 56;
    private const float LarguraUtil = Largura - 2 * Margem;
    private const float AlturaCapa = 470;
    private const float AlturaAberturaModulo = 330;
    private const float AlturaAberturaAula = 190;

    private sealed class CursoPdf
    {
        public string Titulo { get; set; } = "";
        public string Descricao { get; set; } = "";
        public string? RoteiroJson { get; set; }
        public Guid? CapaArquivoId { get; set; }
        public int? MinutosEstimados { get; set; }
    }

    private sealed class AulaPdf
    {
        public int ModuloOrdem { get; set; }
        public string ModuloTitulo { get; set; } = "";
        public string Titulo { get; set; } = "";
        public string? Objetivo { get; set; }
        public string? Conteudo { get; set; }
    }

    private sealed record Modulo(int Numero, string Titulo, IReadOnlyList<AulaPdf> Aulas);

    public async Task<byte[]> Gerar(Guid cursoId, CancellationToken ct)
    {
        CursoPdf curso;
        List<AulaPdf> aulas;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            curso = await conexao.QuerySingleAsync<CursoPdf>("""
                SELECT titulo, descricao, roteiro_json::text AS roteiro_json, capa_arquivo_id, minutos_estimados
                FROM courseai.curso WHERE id = @cursoId
                """, new { cursoId });
            aulas = (await conexao.QueryAsync<AulaPdf>("""
                SELECT m.ordem AS modulo_ordem, m.titulo AS modulo_titulo, a.titulo, a.plano_json->>'objetivo' AS objetivo,
                       a.conteudo_json::text AS conteudo
                FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
                WHERE m.curso_id = @cursoId ORDER BY m.ordem, a.ordem
                """, new { cursoId })).ToList();
        }

        if (aulas.Any(a => a.Conteudo is null))
            throw new InvalidOperationException("O PDF só pode ser gerado com todas as aulas prontas.");

        // Todo texto escrito pela IA passa pela limpeza antes de chegar à fonte do PDF.
        // (O JSON vem do Postgres com os caracteres já decodificados, então a estrutura não é afetada.)
        curso.Titulo = TextoPdf.Limpar(curso.Titulo);
        curso.Descricao = TextoPdf.Limpar(curso.Descricao);
        curso.RoteiroJson = curso.RoteiroJson is null ? null : TextoPdf.Limpar(curso.RoteiroJson);
        foreach (var aula in aulas)
        {
            aula.Titulo = TextoPdf.Limpar(aula.Titulo);
            aula.ModuloTitulo = TextoPdf.Limpar(aula.ModuloTitulo);
            aula.Objetivo = aula.Objetivo is null ? null : TextoPdf.Limpar(aula.Objetivo);
            aula.Conteudo = TextoPdf.Limpar(aula.Conteudo);
        }

        // Módulos numerados pela posição (1, 2, 3…), como o aluno vê no site.
        var modulos = aulas.GroupBy(a => a.ModuloOrdem).OrderBy(g => g.Key)
            .Select((g, i) => new Modulo(i + 1, g.First().ModuloTitulo, g.ToList())).ToList();

        // Cor do curso (da capa) e mídias já preparadas: recortadas no formato de cada lugar e comprimidas.
        var capaOriginal = await LerImagem(curso.CapaArquivoId, ct);
        var paleta = capaOriginal is null ? PaletaCurso.Padrao : await Paleta(capaOriginal, ct);
        var capa = capaOriginal is null ? null : await Preparar(capaOriginal, Largura / AlturaCapa, 1600, ct);

        var midias = new Midias();
        foreach (var modulo in modulos)
            foreach (var (aula, indice) in modulo.Aulas.Select((a, i) => (a, i)))
            {
                using var conteudo = JsonDocument.Parse(aula.Conteudo!);
                foreach (var bloco in conteudo.RootElement.GetProperty("blocos").EnumerateArray())
                {
                    var tipo = Campo(bloco, "tipo");
                    if (tipo == "imagem" && Guid.TryParse(Campo(bloco, "arquivo_id"), out var id) && await LerImagem(id, ct) is { } bytes)
                    {
                        if (Campo(bloco, "papel") == "abertura")
                        {
                            midias.Imagens[(id, "aula")] = await Preparar(bytes, LarguraUtil / AlturaAberturaAula, 1400, ct);
                            // A abertura da primeira aula também abre o módulo, em formato mais alto.
                            if (indice == 0)
                                midias.Imagens[(id, "modulo")] = await Preparar(bytes, Largura / AlturaAberturaModulo, 1600, ct);
                        }
                        else midias.Imagens[(id, "")] = await Preparar(bytes, null, 1400, ct);
                    }
                    else if (tipo == "diagrama" && Campo(bloco, "mermaid") is { Length: > 0 } codigo && !midias.Diagramas.ContainsKey(codigo))
                        midias.Diagramas[codigo] = await mermaid.Desenhar(codigo, paleta, ct);
                }
            }

        var roteiro = curso.RoteiroJson is null ? null : JsonDocument.Parse(curso.RoteiroJson);
        try
        {
            var composicao = new Composicao(curso.Titulo, paleta, midias);
            var documento = Document.Create(doc =>
            {
                composicao.Capa(doc, curso.Titulo, curso.Descricao, capa, modulos.Count, aulas.Count, curso.MinutosEstimados);
                composicao.SobreESumario(doc, roteiro?.RootElement, modulos.Select(m => (m.Numero, m.Titulo, m.Aulas.Select(a => a.Titulo).ToList())).ToList());
                foreach (var modulo in modulos)
                {
                    using var primeira = JsonDocument.Parse(modulo.Aulas[0].Conteudo!);
                    var abertura = AberturaDa(primeira.RootElement);
                    composicao.AberturaModulo(doc, modulo.Numero, modulo.Titulo, modulo.Aulas.Select(a => a.Titulo).ToList(),
                        abertura is { } id ? midias.Imagens.GetValueOrDefault((id, "modulo")) : null);
                    composicao.AulasDoModulo(doc, modulo.Numero, modulo.Titulo,
                        modulo.Aulas.Select(a => (a.Titulo, a.Objetivo, a.Conteudo!)).ToList());
                }
                composicao.Contracapa(doc, curso.Titulo, aulas.Count);
            }).WithMetadata(new DocumentMetadata
            {
                Title = curso.Titulo,
                Subject = curso.Descricao,
                Author = "CourseAI",
                Creator = "CourseAI",
                Language = "pt-BR",
            });
            return documento.GeneratePdf();
        }
        finally
        {
            roteiro?.Dispose();
        }
    }

    private static Guid? AberturaDa(JsonElement conteudo) =>
        conteudo.GetProperty("blocos").EnumerateArray()
            .Where(b => Campo(b, "tipo") == "imagem" && Campo(b, "papel") == "abertura")
            .Select(b => Guid.TryParse(Campo(b, "arquivo_id"), out var id) ? id : (Guid?)null)
            .FirstOrDefault(id => id is not null);

    internal static string Campo(JsonElement e, string nome) =>
        e.TryGetProperty(nome, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

    /// <summary>A cor do curso: o ffmpeg reduz a capa a 48×48 pixels e a paleta escolhe o matiz dominante.</summary>
    private async Task<PaletaCurso> Paleta(byte[] capa, CancellationToken ct)
    {
        if (EhSvg(capa)) return PaletaCurso.Padrao;
        try
        {
            var pixels = await ffmpeg.ProcessarImagem(capa, ["-vf", "scale=48:48:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24"], ct);
            return PaletaCurso.DosPixels(pixels);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Cor da capa não lida; PDF com a cor padrão");
            return PaletaCurso.Padrao;
        }
    }

    /// <summary>
    /// Recorta a imagem no formato do lugar onde ela entra (proporção largura/altura; null = mantém) e comprime em JPEG
    /// com no máximo <paramref name="larguraMaxima"/> pixels: o PDF fica nítido e bem menor. Se o ffmpeg falhar, usa a original.
    /// </summary>
    private async Task<byte[]> Preparar(byte[] imagem, float? proporcao, int larguraMaxima, CancellationToken ct)
    {
        if (EhSvg(imagem)) return imagem;
        var filtros = new List<string>();
        if (proporcao is { } p)
        {
            var r = p.ToString("0.####", CultureInfo.InvariantCulture);
            filtros.Add($"crop='min(iw,ih*{r})':'min(ih,iw/{r})'");
        }
        filtros.Add($"scale='min({larguraMaxima},iw)':-2");
        try
        {
            return await ffmpeg.ProcessarImagem(imagem,
                ["-vf", string.Join(',', filtros), "-frames:v", "1", "-c:v", "mjpeg", "-q:v", "3", "-f", "image2pipe"], ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Imagem não preparada; PDF usa a original");
            return imagem;
        }
    }

    internal static bool EhSvg(byte[] bytes) => bytes.Length > 4 && bytes[0] == '<';

    private async Task<byte[]?> LerImagem(Guid? arquivoId, CancellationToken ct)
    {
        if (arquivoId is not { } id || await arquivos.Obter(id, ct) is not { Status: "pronto" } arquivo) return null;
        await using var conteudo = await arquivos.AbrirConteudo(arquivo, ct);
        if (conteudo is null) return null;
        using var memoria = new MemoryStream();
        await conteudo.CopyToAsync(memoria, ct);
        return memoria.ToArray();
    }

    /// <summary>Imagens (por arquivo e lugar: "aula", "modulo" ou "") e diagramas (por código Mermaid; null = não desenhado).</summary>
    internal sealed class Midias
    {
        public Dictionary<(Guid, string), byte[]> Imagens { get; } = [];
        public Dictionary<string, byte[]?> Diagramas { get; } = [];
    }
}

/// <summary>A diagramação do PDF do curso, com a paleta do curso. Separada da coleta de dados para ficar legível.</summary>
internal sealed partial class Composicao(string tituloCurso, PaletaCurso cor, GeradorPdfCurso.Midias midias)
{
    private const string Sans = "Lato";
    private const string Serif = "Noto Serif";
    private const string Mono = "Noto Sans Mono";
    private const string Texto = EstiloPdf.Texto;
    private const string Suave = EstiloPdf.Suave;
    private static readonly CultureInfo PtBr = new("pt-BR");

    private sealed record Resposta(int Numero, string Aula, string Texto, string Explicacao);

    // ───────────────────────── Capa ─────────────────────────

    public void Capa(IDocumentContainer doc, string titulo, string descricao, byte[]? capa, int modulos, int aulas, int? minutos)
    {
        doc.Page(p =>
        {
            p.Size(PageSizes.A4);
            p.Margin(0);
            p.PageColor(cor.Escuro);
            p.DefaultTextStyle(t => t.FontFamily(Sans).FontColor(Colors.White));
            p.Content().Column(col =>
            {
                if (capa is not null) col.Item().Height(470).Image(capa).FitUnproportionally();
                else col.Item().Height(470).Background(cor.Destaque);

                col.Item().ExtendVertical().PaddingHorizontal(48).PaddingTop(40).PaddingBottom(36).Column(c =>
                {
                    c.Spacing(10);
                    c.Item().Text("CURSO COMPLETO").FontSize(9).Bold().LetterSpacing(0.2f).FontColor(cor.SobreEscuro);
                    c.Item().Text(titulo).FontSize(titulo.Length > 70 ? 24 : 29).Bold().LineHeight(1.15f);
                    if (descricao.Length > 0) c.Item().Text(descricao).FontSize(11.5f).LineHeight(1.45f).FontColor(cor.SobreEscuro);
                    c.Item().PaddingTop(6).Text(Ficha(modulos, aulas, minutos)).FontSize(10).SemiBold();
                    c.Item().ExtendVertical().AlignBottom().Row(r =>
                    {
                        r.AutoItem().PaddingTop(3).Width(9).Height(9).Background(cor.SobreEscuro);
                        r.AutoItem().PaddingLeft(8).Text("CourseAI").FontSize(10).SemiBold();
                    });
                });
            });
        });
    }

    private static string Ficha(int modulos, int aulas, int? minutos)
    {
        var partes = new List<string> { modulos == 1 ? "1 módulo" : $"{modulos} módulos", aulas == 1 ? "1 aula" : $"{aulas} aulas" };
        if (minutos is > 0 and var m)
        {
            var arredondado = (int)Math.Round(m / 5d) * 5;   // "1 h 05" soa preciso demais para uma estimativa
            partes.Add(m < 60 ? $"cerca de {m} minutos"
                : arredondado % 60 == 0 ? $"cerca de {arredondado / 60} h de estudo"
                : $"cerca de {arredondado / 60} h {arredondado % 60} min de estudo");
        }
        return string.Join("  ·  ", partes);
    }

    // ───────────────────── Sobre o curso + sumário ─────────────────────

    public void SobreESumario(IDocumentContainer doc, JsonElement? roteiro, IReadOnlyList<(int Numero, string Titulo, List<string> Aulas)> modulos)
    {
        doc.Page(p =>
        {
            PaginaPadrao(p, cabecalho: false);
            p.Content().Column(col =>
            {
                col.Spacing(8);
                Rotulo(col.Item(), "SOBRE O CURSO");

                if (TextoDe(roteiro, "publico_alvo") is { Length: > 0 } publico)
                {
                    Subtitulo(col.Item(), "Para quem é");
                    col.Item().Text(t => Spans(t, publico));
                }
                if (Lista(roteiro, "objetivos") is { Count: > 0 } objetivos)
                {
                    Subtitulo(col.Item(), "Ao final você vai");
                    foreach (var o in objetivos) Marcador(col.Item(), o);
                }
                if (Lista(roteiro, "pre_requisitos") is { Count: > 0 } requisitos)
                {
                    Subtitulo(col.Item(), "Antes de começar");
                    foreach (var r in requisitos) Marcador(col.Item(), r);
                }
                if (TextoDe(roteiro, "aviso") is { Length: > 0 } aviso)
                    col.Item().PaddingTop(10).Element(e => Caixa(e, "AVISO", "#FEF6E7", "#B45309", c => c.Item().Text(t => Spans(t, aviso))));

                col.Item().PageBreak();
                Rotulo(col.Item(), "SUMÁRIO");
                col.Item().Height(6);
                foreach (var (numero, titulo, aulas) in modulos)
                {
                    col.Item().PaddingTop(10).SectionLink($"modulo-{numero}").Row(r =>
                    {
                        r.ConstantItem(84).Text($"MÓDULO {numero}").FontFamily(Sans).FontSize(8.5f).Bold().LetterSpacing(0.12f).FontColor(cor.Destaque);
                        r.RelativeItem().Text(titulo).FontFamily(Sans).FontSize(12).Bold();
                    });
                    for (var i = 0; i < aulas.Count; i++)
                    {
                        var secao = $"aula-{numero}-{i + 1}";
                        col.Item().SectionLink(secao).BorderBottom(0.5f).BorderColor(cor.Borda).PaddingVertical(5).Row(r =>
                        {
                            r.ConstantItem(84).Text($"{numero}.{i + 1}").FontFamily(Sans).FontSize(10).FontColor(Suave);
                            r.RelativeItem().Text(aulas[i]).FontFamily(Sans).FontSize(10.5f);
                            r.ConstantItem(36).AlignRight().Text(t => t.BeginPageNumberOfSection(secao).FontFamily(Sans).FontSize(10).FontColor(cor.Destaque));
                        });
                    }
                }
            });
        });
    }

    private static string TextoDe(JsonElement? e, string campo) =>
        e is { } x && x.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

    private static List<string> Lista(JsonElement? e, string campo) =>
        e is { } x && x.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.Array
            ? v.EnumerateArray().Where(i => i.ValueKind == JsonValueKind.String).Select(i => i.GetString()!).Where(s => s.Length > 0).ToList()
            : [];

    // ───────────────────── Abertura do módulo ─────────────────────

    public void AberturaModulo(IDocumentContainer doc, int numero, string titulo, IReadOnlyList<string> aulas, byte[]? imagem)
    {
        doc.Page(p =>
        {
            p.Size(PageSizes.A4);
            p.Margin(0);
            p.DefaultTextStyle(t => t.FontFamily(Sans).FontColor(Texto));
            p.Content().Section($"modulo-{numero}").Column(col =>
            {
                if (imagem is not null) col.Item().Height(330).Image(imagem).FitUnproportionally();
                else col.Item().Height(330).Background(cor.Escuro).AlignBottom().Padding(48)
                    .Text(numero.ToString("00")).FontSize(72).Bold().FontColor(cor.SobreEscuro);

                col.Item().PaddingHorizontal(56).PaddingTop(40).Column(c =>
                {
                    c.Spacing(8);
                    c.Item().Text($"MÓDULO {numero}").FontSize(10).Bold().LetterSpacing(0.2f).FontColor(cor.Destaque);
                    c.Item().Text(titulo).FontSize(27).Bold().LineHeight(1.15f);
                    c.Item().PaddingTop(4).Width(48).Height(3).Background(cor.Destaque);
                    c.Item().PaddingTop(18).Text("NESTE MÓDULO").FontSize(8.5f).Bold().LetterSpacing(0.15f).FontColor(Suave);
                    for (var i = 0; i < aulas.Count; i++)
                    {
                        var secao = $"aula-{numero}-{i + 1}";
                        c.Item().SectionLink(secao).BorderBottom(0.5f).BorderColor(cor.Borda).PaddingVertical(7).Row(r =>
                        {
                            r.ConstantItem(40).Text($"{numero}.{i + 1}").FontSize(11).Bold().FontColor(cor.Destaque);
                            r.RelativeItem().Text(aulas[i]).FontSize(11.5f);
                            r.ConstantItem(36).AlignRight().Text(t => t.BeginPageNumberOfSection(secao).FontSize(10).FontColor(Suave));
                        });
                    }
                });
            });
        });
    }

    // ───────────────────── Aulas + gabarito ─────────────────────

    public void AulasDoModulo(IDocumentContainer doc, int numero, string tituloModulo, IReadOnlyList<(string Titulo, string? Objetivo, string Conteudo)> aulas)
    {
        var respostas = new List<Resposta>();
        doc.Page(p =>
        {
            PaginaPadrao(p, cabecalho: true, $"Módulo {numero} · {tituloModulo}");
            p.Content().Column(col =>
            {
                col.Spacing(9);
                for (var i = 0; i < aulas.Count; i++)
                {
                    var (titulo, objetivo, conteudo) = aulas[i];
                    var rotulo = $"{numero}.{i + 1}";
                    if (i > 0) col.Item().PageBreak();

                    col.Item().Section($"aula-{numero}-{i + 1}").Column(c =>
                    {
                        c.Spacing(5);
                        c.Item().Text($"AULA {rotulo}").FontFamily(Sans).FontSize(9).Bold().LetterSpacing(0.18f).FontColor(cor.Destaque);
                        c.Item().Text(titulo).FontFamily(Sans).FontSize(21).Bold().LineHeight(1.2f);
                        if (objetivo is { Length: > 0 })
                            c.Item().PaddingTop(2).Text(objetivo).FontSize(10).Italic().FontColor(Suave);
                    });

                    using var json = JsonDocument.Parse(conteudo);
                    var blocos = json.RootElement.GetProperty("blocos").EnumerateArray().ToList();
                    // A imagem de abertura vem logo depois do título, larga, onde quer que o redator a tenha posto. Na
                    // primeira aula do módulo ela já abriu o módulo, na página anterior: não se repete.
                    var abertura = blocos.FirstOrDefault(b => Campo(b, "tipo") == "imagem" && Campo(b, "papel") == "abertura");
                    if (i > 0 && abertura.ValueKind != JsonValueKind.Undefined && Guid.TryParse(Campo(abertura, "arquivo_id"), out var id)
                        && midias.Imagens.TryGetValue((id, "aula"), out var banner))
                        col.Item().PaddingTop(4).PaddingBottom(6).Height(190).CornerRadius(10).Image(banner).FitUnproportionally();

                    foreach (var bloco in blocos)
                        if (!(Campo(bloco, "tipo") == "imagem" && Campo(bloco, "papel") == "abertura"))
                            Bloco(col, bloco, rotulo, respostas);
                }

                if (respostas.Count > 0) Gabarito(col, numero, respostas);
            });
        });
    }

    private void Gabarito(ColumnDescriptor col, int modulo, List<Resposta> respostas)
    {
        // Página própria, como num livro: não começa no pé de uma página nem se mistura com a última aula.
        col.Item().PageBreak();
        col.Item().Column(c =>
        {
            c.Spacing(4);
            Rotulo(c.Item(), $"GABARITO DO MÓDULO {modulo}");
            c.Item().Text("Confira depois de tentar: errar e entender o porquê também é aprender.").FontSize(9.5f).Italic().FontColor(Suave);
        });
        foreach (var r in respostas)
            col.Item().ShowEntire().PaddingTop(4).Row(row =>
            {
                row.ConstantItem(26).Height(20).Background(cor.Claro).CornerRadius(4).AlignCenter().AlignMiddle()
                    .Text(r.Numero.ToString()).FontFamily(Sans).FontSize(9).Bold().FontColor(cor.Destaque);
                row.RelativeItem().PaddingLeft(10).Column(c =>
                {
                    c.Item().Text($"Aula {r.Aula}").FontFamily(Sans).FontSize(8).Bold().LetterSpacing(0.1f).FontColor(Suave);
                    c.Item().Text(t => Spans(t, r.Texto));
                    if (r.Explicacao.Length > 0) c.Item().Text(t => { t.DefaultTextStyle(e => e.FontSize(9.5f).FontColor(Suave)); Spans(t, r.Explicacao); });
                });
            });
    }

    // ───────────────────── Contracapa ─────────────────────

    public void Contracapa(IDocumentContainer doc, string titulo, int aulas)
    {
        doc.Page(p =>
        {
            p.Size(PageSizes.A4);
            p.Margin(0);
            p.PageColor(cor.Escuro);
            p.DefaultTextStyle(t => t.FontFamily(Sans).FontColor(Colors.White));
            p.Content().Padding(64).Column(col =>
            {
                col.Item().ExtendVertical().AlignMiddle().Column(c =>
                {
                    c.Spacing(12);
                    c.Item().Width(48).Height(3).Background(cor.SobreEscuro);
                    c.Item().Text("FIM DO CURSO").FontSize(9).Bold().LetterSpacing(0.2f).FontColor(cor.SobreEscuro);
                    c.Item().Text(titulo).FontSize(24).Bold().LineHeight(1.2f);
                    c.Item().Text($"{aulas} aulas para consultar sempre que precisar. Os resumos no fim de cada aula são o caminho mais curto para revisar.")
                        .FontSize(11).LineHeight(1.5f).FontColor(cor.SobreEscuro);
                });
                col.Item().Row(r =>
                {
                    r.AutoItem().PaddingTop(3).Width(9).Height(9).Background(cor.SobreEscuro);
                    r.AutoItem().PaddingLeft(8).Text("CourseAI").FontSize(10).SemiBold();
                });
            });
        });
    }

    // ───────────────────── Página padrão ─────────────────────

    private void PaginaPadrao(PageDescriptor p, bool cabecalho, string? direita = null)
    {
        p.Size(PageSizes.A4);
        p.MarginHorizontal(56);
        p.MarginTop(cabecalho ? 34 : 56);
        p.MarginBottom(34);
        p.DefaultTextStyle(t => t.FontFamily(Serif).FontSize(10.5f).LineHeight(1.55f).FontColor(Texto));
        if (cabecalho)
            p.Header().PaddingBottom(20).Column(c =>
            {
                c.Item().BorderBottom(0.5f).BorderColor(cor.Borda).PaddingBottom(6).Row(r =>
                {
                    r.RelativeItem().Text(tituloCurso).FontFamily(Sans).FontSize(7.5f).FontColor(Suave);
                    r.AutoItem().PaddingLeft(12).Text(direita ?? "").FontFamily(Sans).FontSize(7.5f).SemiBold().FontColor(cor.Destaque);
                });
            });
        p.Footer().PaddingTop(12).AlignCenter().Text(t => t.CurrentPageNumber().FontFamily(Sans).FontSize(8.5f).FontColor(Suave));
    }

    // ───────────────────── Blocos ─────────────────────

    private static string Campo(JsonElement e, string nome) => GeradorPdfCurso.Campo(e, nome);

    private void Bloco(ColumnDescriptor col, JsonElement b, string aula, List<Resposta> respostas)
    {
        string S(string campo) => Campo(b, campo);
        IEnumerable<JsonElement> L(string campo) => b.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];
        List<string> LT(string campo) => L(campo).Where(i => i.ValueKind == JsonValueKind.String).Select(i => i.GetString()!).ToList();

        switch (S("tipo"))
        {
            case "texto": Markdown(col, S("markdown")); break;

            case "passo_a_passo":
                if (S("titulo").Length > 0) Subtitulo(col.Item(), S("titulo"));
                var n = 0;
                foreach (var passo in L("passos"))
                {
                    var numero = ++n;
                    col.Item().ShowEntire().Row(r =>
                    {
                        r.ConstantItem(30).PaddingTop(1).Width(20).Height(20).Background(cor.Destaque).CornerRadius(10)
                            .AlignCenter().AlignMiddle().Text(numero.ToString()).FontFamily(Sans).FontSize(9).Bold().FontColor(Colors.White);
                        r.RelativeItem().Column(c =>
                        {
                            c.Item().Text(Campo(passo, "titulo")).FontFamily(Sans).FontSize(11).Bold();
                            c.Item().Text(t => Spans(t, Campo(passo, "descricao")));
                            if (Campo(passo, "dica") is { Length: > 0 } dica)
                                c.Item().Text(t => { t.DefaultTextStyle(e => e.FontSize(9.5f).Italic().FontColor(Suave)); Spans(t, dica); });
                        });
                    });
                }
                break;

            case "lista_materiais":
                if (S("titulo").Length > 0) Subtitulo(col.Item(), S("titulo"));
                foreach (var i in L("itens"))
                    col.Item().BorderBottom(0.5f).BorderColor(cor.Borda).PaddingVertical(4).Row(r =>
                    {
                        r.RelativeItem().Text(t =>
                        {
                            t.Span(Campo(i, "nome")).SemiBold();
                            if (Campo(i, "observacao") is { Length: > 0 } obs) t.Span($"  {obs}").FontSize(9.5f).FontColor(Suave);
                        });
                        r.AutoItem().PaddingLeft(12).Text(Campo(i, "quantidade")).FontFamily(Sans).FontSize(10).Bold().FontColor(cor.Destaque);
                    });
                break;

            case "codigo":
                col.Item().Background("#F4F4F5").CornerRadius(8).Padding(12).Column(c =>
                {
                    c.Spacing(6);
                    var cabecalho = string.Join("  ·  ", new[] { S("arquivo"), S("linguagem") }.Where(x => x.Length > 0));
                    if (cabecalho.Length > 0) c.Item().Text(cabecalho).FontFamily(Sans).FontSize(8).Bold().FontColor(Suave);
                    c.Item().Text(S("codigo")).FontFamily(Mono).FontSize(8.5f).LineHeight(1.35f);
                    if (S("saida").Length > 0)
                    {
                        c.Item().PaddingTop(4).Text("SAÍDA").FontFamily(Sans).FontSize(7.5f).Bold().LetterSpacing(0.15f).FontColor(Suave);
                        c.Item().Background(Colors.White).CornerRadius(4).Padding(8).Text(S("saida")).FontFamily(Mono).FontSize(8.5f);
                    }
                });
                Markdown(col, S("explicacao"));
                break;

            case "formula":
                col.Item().PaddingVertical(4).AlignCenter().Text(S("leitura")).FontSize(12).Italic().FontColor(cor.Destaque);
                Markdown(col, S("explicacao"));
                break;

            case "exemplo_resolvido":
                col.Item().BorderLeft(3).BorderColor(cor.Destaque).PaddingLeft(14).PaddingVertical(4).Column(c =>
                {
                    c.Spacing(5);
                    c.Item().Text("EXEMPLO RESOLVIDO").FontFamily(Sans).FontSize(8).Bold().LetterSpacing(0.15f).FontColor(cor.Destaque);
                    c.Item().Text(t => Spans(t, S("enunciado")));
                    var p = 0;
                    foreach (var passo in LT("passos")) Numerado(c.Item(), ++p, passo);
                    c.Item().Text(t => { t.Span("Resposta: ").Bold(); Spans(t, S("resposta")); });
                });
                break;

            case "exercicio":
                var numeroExercicio = respostas.Count + 1;
                respostas.Add(new Resposta(numeroExercicio, aula, S("resposta"), S("explicacao")));
                col.Item().ShowEntire().PaddingTop(4).Border(1).BorderColor(cor.Borda).CornerRadius(10).Padding(14).Column(c =>
                {
                    c.Spacing(6);
                    c.Item().Text($"EXERCÍCIO {numeroExercicio}").FontFamily(Sans).FontSize(8).Bold().LetterSpacing(0.15f).FontColor(cor.Destaque);
                    c.Item().Text(t => Spans(t, S("enunciado")));
                    var alternativas = LT("alternativas");
                    for (var a = 0; a < alternativas.Count; a++)
                    {
                        var letra = (char)('a' + a);
                        var texto = alternativas[a];
                        c.Item().Row(r =>
                        {
                            r.ConstantItem(22).Text($"{letra})").FontFamily(Sans).FontSize(10).Bold().FontColor(cor.Destaque);
                            r.RelativeItem().Text(t => Spans(t, texto));
                        });
                    }
                    // Questão aberta ou prática: linhas para escrever no material impresso.
                    if (alternativas.Count == 0)
                        for (var l = 0; l < 3; l++) c.Item().Height(20).BorderBottom(0.5f).BorderColor(cor.Borda);
                    c.Item().PaddingTop(2).Text("Resposta no gabarito, no fim do módulo.").FontFamily(Sans).FontSize(8).FontColor(Suave);
                });
                break;

            case "tabela":
                Tabela(col, S("titulo"), LT("colunas"), L("linhas").Select(l => l.EnumerateArray().Select(c => c.GetString() ?? "").ToList()).ToList());
                break;

            case "atalhos":
                Tabela(col, "Atalhos", ["Ação", "Windows", "Mac"],
                    L("itens").Select(i => new List<string> { Campo(i, "acao"), Campo(i, "windows"), Campo(i, "mac") }).ToList());
                break;

            case "vocabulario":
                var temExemplo = L("itens").Any(i => Campo(i, "exemplo").Length > 0);
                Tabela(col, "", temExemplo ? ["Termo", "Tradução", "Exemplo"] : ["Termo", "Tradução"],
                    L("itens").Select(i => temExemplo
                        ? new List<string> { Campo(i, "termo"), Campo(i, "traducao"), Campo(i, "exemplo") }
                        : [Campo(i, "termo"), Campo(i, "traducao")]).ToList(), primeiraEmNegrito: true);
                break;

            case "pronuncia":
                foreach (var i in L("itens"))
                    col.Item().BorderBottom(0.5f).BorderColor(cor.Borda).PaddingVertical(5).Column(c =>
                    {
                        c.Item().Text(t =>
                        {
                            t.Span(Campo(i, "palavra")).FontFamily(Sans).Bold();
                            t.Span("   ");
                            var silabas = Campo(i, "silabas").Split('-');
                            for (var s = 0; s < silabas.Length; s++)
                            {
                                var tonica = silabas[s].Length > 0 && silabas[s] == silabas[s].ToUpperInvariant() && silabas[s].Any(char.IsLetter);
                                var span = t.Span(silabas[s]).FontFamily(Sans).FontColor(tonica ? cor.Destaque : Suave);
                                if (tonica) span.Bold();
                                if (s < silabas.Length - 1) t.Span("·").FontColor(cor.Borda);
                            }
                        });
                        if (Campo(i, "observacao") is { Length: > 0 } obs) c.Item().Text(obs).FontSize(9.5f).Italic().FontColor(Suave);
                    });
                break;

            case "dialogo":
                foreach (var f in L("falas"))
                    col.Item().ShowEntire().PaddingVertical(2).Column(c =>
                    {
                        c.Item().Text(Campo(f, "personagem").ToUpper(PtBr)).FontFamily(Sans).FontSize(8).Bold().LetterSpacing(0.1f).FontColor(cor.Destaque);
                        c.Item().Text(t => Spans(t, Campo(f, "texto")));
                        if (Campo(f, "traducao") is { Length: > 0 } traducao) c.Item().Text(traducao).FontSize(9.5f).Italic().FontColor(Suave);
                    });
                break;

            case "dica":
                col.Item().EnsureSpace(70).Element(e => Caixa(e, "DICA", cor.Claro, cor.Destaque, c => c.Item().Text(t => Spans(t, S("texto")))));
                break;

            case "alerta":
                var seguranca = S("nivel") == "seguranca";
                col.Item().EnsureSpace(70).Element(e => Caixa(e, seguranca ? "SEGURANÇA" : "ATENÇÃO",
                    seguranca ? "#FDEDED" : "#FEF6E7", seguranca ? "#B91C1C" : "#B45309", c => c.Item().Text(t => Spans(t, S("texto")))));
                break;

            case "diagrama":
                var desenho = midias.Diagramas.GetValueOrDefault(S("mermaid"));
                if (desenho is not null) Figura(col, desenho, S("legenda"), 320);
                else col.Item().EnsureSpace(70).Element(e => Caixa(e, "DIAGRAMA", cor.Claro, cor.Destaque, c =>
                {
                    c.Item().Text(t => Spans(t, S("legenda")));
                    c.Item().Text("Versão interativa na plataforma.").FontFamily(Sans).FontSize(8).FontColor(Suave);
                }));
                break;

            case "imagem":
                if (Guid.TryParse(S("arquivo_id"), out var id) && midias.Imagens.TryGetValue((id, ""), out var imagem))
                    Figura(col, imagem, S("legenda"), 300);
                break;

            case "resumo":
                col.Item().ShowEntire().PaddingTop(8).Background(cor.Claro).CornerRadius(10).Padding(16).Column(c =>
                {
                    c.Spacing(5);
                    c.Item().Text("RESUMO DA AULA").FontFamily(Sans).FontSize(8).Bold().LetterSpacing(0.15f).FontColor(cor.Destaque);
                    foreach (var ponto in LT("pontos")) Marcador(c.Item(), ponto);
                    if (S("gancho").Length > 0)
                        c.Item().PaddingTop(6).BorderTop(0.5f).BorderColor(cor.Borda).PaddingTop(8)
                            .Text(t => { t.DefaultTextStyle(e => e.Italic().FontColor(Suave)); Spans(t, S("gancho")); });
                });
                break;

            case "checklist":
                // A caixinha é desenhada (borda), não um caractere: não depende da fonte.
                foreach (var item in LT("itens"))
                    col.Item().Row(r =>
                    {
                        r.ConstantItem(22).PaddingTop(4).Width(11).Height(11).Border(1.2f).BorderColor(cor.Destaque).CornerRadius(2);
                        r.RelativeItem().Text(t => Spans(t, item));
                    });
                break;

            case "calculadora":
                col.Item().EnsureSpace(90).Element(e => Caixa(e, "CALCULADORA", cor.Claro, cor.Destaque, c =>
                {
                    c.Item().Text(S("titulo")).FontFamily(Sans).FontSize(11).Bold();
                    c.Item().Text(t => Spans(t, S("explicacao")));
                    foreach (var v in L("variaveis"))
                    {
                        var valor = v.TryGetProperty("valor", out var x) && x.ValueKind == JsonValueKind.Number ? x.GetDouble() : 0;
                        var unidade = Campo(v, "unidade");
                        var formatado = unidade switch
                        {
                            "reais" => valor.ToString("C", PtBr),
                            "porcentagem" => $"{valor.ToString("0.##", PtBr)}%",
                            _ => $"{valor.ToString("0.##", PtBr)} {Campo(v, "sufixo")}".Trim(),
                        };
                        c.Item().Text(t => { t.Span($"{Campo(v, "rotulo")}: ").FontColor(Suave); t.Span(formatado).SemiBold(); });
                    }
                    c.Item().PaddingTop(2).Text("Na plataforma, troque os valores pelos seus e veja o resultado na hora.")
                        .FontFamily(Sans).FontSize(8).FontColor(Suave);
                }));
                break;

            case "modelo":
                col.Item().EnsureSpace(90).Border(1).BorderColor(cor.Borda).CornerRadius(10).Padding(14).Column(c =>
                {
                    c.Spacing(6);
                    c.Item().Text("MODELO PARA USAR").FontFamily(Sans).FontSize(8).Bold().LetterSpacing(0.15f).FontColor(cor.Destaque);
                    c.Item().Text(S("titulo")).FontFamily(Sans).FontSize(11.5f).Bold();
                    c.Item().Text(t => { t.DefaultTextStyle(e => e.FontColor(Suave)); Spans(t, S("descricao")); });
                    if (S("formato") == "planilha")
                        Tabela(c, "", LT("colunas"), L("linhas").Select(l => l.EnumerateArray().Select(x => x.GetString() ?? "").ToList()).ToList());
                    else Markdown(c, S("texto"));
                });
                break;
        }
    }

    /// <summary>Imagem ou diagrama com a legenda: os dois sempre na mesma página.</summary>
    private static void Figura(ColumnDescriptor col, byte[] bytes, string legenda, float alturaMaxima)
    {
        col.Item().ShowEntire().PaddingVertical(6).Column(c =>
        {
            c.Spacing(6);
            if (GeradorPdfCurso.EhSvg(bytes)) c.Item().MaxHeight(alturaMaxima).AlignCenter().Svg(System.Text.Encoding.UTF8.GetString(bytes)).FitArea();
            else c.Item().MaxHeight(alturaMaxima).AlignCenter().CornerRadius(8).Image(bytes).FitArea();
            if (legenda.Length > 0)
                c.Item().PaddingHorizontal(24).AlignCenter().Text(legenda).FontFamily(Sans).FontSize(8.5f).Italic().FontColor(Suave).AlignCenter();
        });
    }

    private static void Caixa(IContainer container, string rotulo, string fundo, string corRotulo, Action<ColumnDescriptor> conteudo) =>
        container.PaddingVertical(2).Background(fundo).CornerRadius(10).Padding(14).Column(c =>
        {
            c.Spacing(4);
            c.Item().Text(rotulo).FontFamily(Sans).FontSize(8).Bold().LetterSpacing(0.15f).FontColor(corRotulo);
            conteudo(c);
        });

    private void Rotulo(IContainer item, string texto) =>
        item.Text(texto).FontFamily(Sans).FontSize(9).Bold().LetterSpacing(0.2f).FontColor(cor.Destaque);

    /// <summary>Subtítulo que nunca fica sozinho no pé da página.</summary>
    private static void Subtitulo(IContainer item, string texto) =>
        item.EnsureSpace(80).PaddingTop(10).Text(texto).FontFamily(Sans).FontSize(13).Bold();

    /// <summary>Markdown simples: subtítulos (#), listas (- / 1.), parágrafos e **negrito**.</summary>
    private void Markdown(ColumnDescriptor col, string markdown)
    {
        foreach (var linha in markdown.Replace("\r\n", "\n").Split('\n').Select(l => l.TrimEnd()))
        {
            if (linha.Length == 0) continue;
            if (linha.StartsWith('#')) Subtitulo(col.Item(), linha.TrimStart('#', ' '));
            else if (linha.StartsWith("- ") || linha.StartsWith("* ")) Marcador(col.Item(), linha[2..]);
            else if (ItemNumerado().Match(linha) is { Success: true } m) Numerado(col.Item(), int.Parse(m.Groups[1].Value), m.Groups[2].Value);
            else col.Item().Text(t => Spans(t, linha));
        }
    }

    private static void Spans(TextDescriptor t, string texto)
    {
        var partes = texto.Split("**");
        for (var i = 0; i < partes.Length; i++)
        {
            var limpo = partes[i].Replace("`", "").Replace("*", "").Replace("_", "");
            if (i % 2 == 1) t.Span(limpo).Bold();
            else t.Span(limpo);
        }
    }

    private void Marcador(IContainer item, string texto) =>
        item.PaddingLeft(2).Row(r =>
        {
            r.ConstantItem(16).PaddingTop(6).Width(5).Height(5).Background(cor.Destaque).CornerRadius(2.5f);
            r.RelativeItem().Text(t => Spans(t, texto));
        });

    private void Numerado(IContainer item, int numero, string texto) =>
        item.PaddingLeft(2).Row(r =>
        {
            r.ConstantItem(20).Text($"{numero}.").FontFamily(Sans).Bold().FontColor(cor.Destaque);
            r.RelativeItem().Text(t => Spans(t, texto));
        });

    private void Tabela(ColumnDescriptor col, string titulo, List<string> colunas, List<List<string>> linhas, bool primeiraEmNegrito = false)
    {
        if (colunas.Count == 0) return;
        if (titulo.Length > 0) col.Item().EnsureSpace(80).PaddingTop(4).Text(titulo).FontFamily(Sans).FontSize(10.5f).Bold();
        col.Item().Table(tabela =>
        {
            tabela.ColumnsDefinition(c => { foreach (var _ in colunas) c.RelativeColumn(); });
            tabela.Header(h =>
            {
                foreach (var c in colunas)
                    h.Cell().Background(cor.Claro).PaddingVertical(6).PaddingHorizontal(6)
                        .Text(c).FontFamily(Sans).FontSize(8.5f).Bold().FontColor(cor.Destaque);
            });
            for (var l = 0; l < linhas.Count; l++)
                for (var i = 0; i < colunas.Count; i++)
                {
                    var texto = i < linhas[l].Count ? linhas[l][i] : "";
                    var celula = tabela.Cell().BorderBottom(0.5f).BorderColor(cor.Borda).PaddingVertical(5).PaddingHorizontal(6)
                        .Text(texto).FontFamily(Sans).FontSize(9).LineHeight(1.35f);
                    if (primeiraEmNegrito && i == 0) celula.Bold();
                }
        });
    }

    [GeneratedRegex(@"^(\d+)\.\s+(.*)$")] private static partial Regex ItemNumerado();
}
