using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using CourseAi.Infra.Armazenamento;
using Dapper;
using Microsoft.Extensions.Options;
using Npgsql;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace CourseAi.Infra.Pdf;

public sealed class OpcoesAplicacao
{
    public const string Secao = "Aplicacao";

    /// <summary>Endereço público do frontend, usado no link de verificação do certificado.</summary>
    public string UrlPublica { get; set; } = "http://localhost:4200";
}

internal static class EstiloPdf
{
    /// <summary>
    /// Licença Community do QuestPDF (gratuita para faturamento anual abaixo de US$ 1 milhão).
    /// Caractere sem suporte na fonte não derruba mais o documento (vira espaço vazio); o texto já chega limpo
    /// por <see cref="TextoPdf.Limpar"/>, então isso é só a última rede de segurança.
    /// </summary>
    public static void GarantirLicenca()
    {
        QuestPDF.Settings.License = LicenseType.Community;
        QuestPDF.Settings.ThrowOnMissingTextGlyphs = false;
        RegistrarFontes();
    }

    private static bool fontesRegistradas;

    /// <summary>Fontes que acompanham o projeto (backend/fontes): o PDF sai igual em qualquer servidor.</summary>
    private static void RegistrarFontes()
    {
        if (fontesRegistradas) return;
        fontesRegistradas = true;
        var pasta = Path.Combine(AppContext.BaseDirectory, "fontes");
        if (!Directory.Exists(pasta)) return;
        foreach (var arquivo in Directory.EnumerateFiles(pasta, "*.ttf"))
        {
            using var fonte = File.OpenRead(arquivo);
            QuestPDF.Drawing.FontManager.RegisterFontFromStream(fonte);
        }
    }

    public const string Verde = "#10B981";
    public const string Texto = "#18181B";
    public const string Suave = "#6B7280";
    public const string Borda = "#E4E7EB";
    public const string Fundo = "#F7F9FA";
}

/// <summary>
/// Prepara texto vindo da IA para a fonte do PDF (Lato: latim, acentos e pontuação comum).
/// Emojis e símbolos sem suporte saem; setas viram equivalentes em texto.
/// </summary>
public static class TextoPdf
{
    private static readonly Dictionary<string, string> Trocas = new()
    {
        ["→"] = "->", ["←"] = "<-", ["⇒"] = "=>", ["↔"] = "<->",
        ["✓"] = "", ["✔"] = "", ["✗"] = "", ["✘"] = "", ["☐"] = "", ["☑"] = "", ["☒"] = "",
        ["★"] = "*", ["☆"] = "*", ["≥"] = ">=", ["≤"] = "<=", ["≠"] = "!=",
    };

    public static string Limpar(string? texto)
    {
        if (string.IsNullOrEmpty(texto)) return "";
        foreach (var (de, para) in Trocas) texto = texto.Replace(de, para);

        var saida = new System.Text.StringBuilder(texto.Length);
        foreach (var runa in texto.EnumerateRunes())
        {
            var categoria = Rune.GetUnicodeCategory(runa);
            var ehEmoji = runa.Value > 0xFFFF                       // emojis e símbolos fora do plano básico
                          || runa.Value is >= 0x2600 and <= 0x27BF   // símbolos diversos e dingbats
                          || runa.Value is 0xFE0F or 0x200D          // seletor de variação e "zero width joiner" de emojis
                          // Demais símbolos acima do bloco latino (preserva °, ©, ® etc., que a fonte tem).
                          || (categoria == UnicodeCategory.OtherSymbol && runa.Value >= 0x2000);
            if (!ehEmoji) saida.Append(runa.ToString());
        }
        return saida.ToString().Trim();
    }
}

public sealed record DadosCertificado(
    string NomeAluno, string TituloCurso, decimal Horas, IReadOnlyList<string> Temas, DateTime EmitidoEm, string Codigo);

/// <summary>Certificado de conclusão em A4 paisagem, minimalista, com código de verificação.</summary>
public sealed class GeradorPdfCertificado(IOptions<OpcoesAplicacao> opcoes)
{
    static GeradorPdfCertificado() => EstiloPdf.GarantirLicenca();

    public byte[] Gerar(DadosCertificado d)
    {
        d = d with
        {
            NomeAluno = TextoPdf.Limpar(d.NomeAluno),
            TituloCurso = TextoPdf.Limpar(d.TituloCurso),
            Temas = d.Temas.Select(TextoPdf.Limpar).ToList(),
        };
        var data = d.EmitidoEm.ToString("d 'de' MMMM 'de' yyyy", new CultureInfo("pt-BR"));
        var horas = d.Horas.ToString("0.#", new CultureInfo("pt-BR"));
        var link = $"{opcoes.Value.UrlPublica.TrimEnd('/')}/certificado/{d.Codigo}";

        return Document.Create(doc => doc.Page(pagina =>
        {
            pagina.Size(PageSizes.A4.Landscape());
            pagina.Margin(48);
            pagina.PageColor(Colors.White);
            pagina.DefaultTextStyle(t => t.FontSize(12).FontColor(EstiloPdf.Texto));

            pagina.Content().Border(1).BorderColor(EstiloPdf.Borda).Padding(48).Column(col =>
            {
                col.Spacing(14);
                col.Item().Row(r =>
                {
                    r.ConstantItem(12).Height(12).Background(EstiloPdf.Verde);
                    r.RelativeItem().PaddingLeft(10).Text("CourseAI").FontSize(14).SemiBold();
                });

                col.Item().PaddingTop(30).Text("CERTIFICADO DE CONCLUSÃO").FontSize(13).LetterSpacing(0.15f).FontColor(EstiloPdf.Verde).SemiBold();
                col.Item().Text("Certificamos que").FontColor(EstiloPdf.Suave);
                col.Item().Text(d.NomeAluno).FontSize(34).Bold();
                col.Item().Text(t =>
                {
                    t.Span("concluiu o curso ").FontColor(EstiloPdf.Suave);
                    t.Span(d.TituloCurso).SemiBold();
                    t.Span($", com carga horária estimada de {horas} horas.").FontColor(EstiloPdf.Suave);
                });

                if (d.Temas.Count > 0)
                    col.Item().PaddingTop(6).Text($"Temas abordados: {string.Join(" · ", d.Temas)}.").FontSize(10).FontColor(EstiloPdf.Suave);

                col.Item().ExtendVertical().AlignBottom().Row(r =>
                {
                    r.RelativeItem().Column(c =>
                    {
                        c.Item().Text(data);
                        c.Item().Text("Data de emissão").FontSize(9).FontColor(EstiloPdf.Suave);
                    });
                    r.RelativeItem().AlignRight().Column(c =>
                    {
                        c.Item().AlignRight().Text($"Código: {d.Codigo}").SemiBold();
                        c.Item().AlignRight().Text($"Verifique em {link}").FontSize(9).FontColor(EstiloPdf.Suave);
                    });
                });

                col.Item().Text("Certificado livre de curso online, sem reconhecimento oficial de instituição de ensino.")
                    .FontSize(8).FontColor(EstiloPdf.Suave);
            });
        })).GeneratePdf();
    }
}
