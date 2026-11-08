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

/// <summary>PDF do curso completo: capa, objetivos e todas as aulas, com os blocos convertidos para texto.</summary>
public sealed partial class GeradorPdfCurso(NpgsqlDataSource dataSource, RepositorioArquivos arquivos)
{
    static GeradorPdfCurso() => EstiloPdf.GarantirLicenca();

    private sealed class CursoPdf
    {
        public string Titulo { get; set; } = "";
        public string Descricao { get; set; } = "";
        public string? RoteiroJson { get; set; }
        public Guid? CapaArquivoId { get; set; }
    }

    private sealed class AulaPdf
    {
        public int ModuloOrdem { get; set; }
        public string ModuloTitulo { get; set; } = "";
        public string Titulo { get; set; } = "";
        public string? Conteudo { get; set; }
    }

    public async Task<byte[]> Gerar(Guid cursoId, CancellationToken ct)
    {
        CursoPdf curso;
        List<AulaPdf> aulas;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            curso = await conexao.QuerySingleAsync<CursoPdf>(
                "SELECT titulo, descricao, roteiro_json::text AS roteiro_json, capa_arquivo_id FROM courseai.curso WHERE id = @cursoId", new { cursoId });
            aulas = (await conexao.QueryAsync<AulaPdf>("""
                SELECT m.ordem AS modulo_ordem, m.titulo AS modulo_titulo, a.titulo, a.conteudo_json::text AS conteudo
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
            aula.Conteudo = TextoPdf.Limpar(aula.Conteudo);
        }

        var capa = await LerImagem(curso.CapaArquivoId, ct);
        var imagens = new Dictionary<Guid, byte[]>();
        foreach (var aula in aulas)
            foreach (var id in IdsImagens(aula.Conteudo!))
                if (await LerImagem(id, ct) is { } bytes) imagens[id] = bytes;

        var objetivos = new List<string>();
        if (curso.RoteiroJson is not null)
        {
            using var roteiro = JsonDocument.Parse(curso.RoteiroJson);
            objetivos = roteiro.RootElement.GetProperty("objetivos").EnumerateArray().Select(e => e.GetString()!).ToList();
        }

        return Document.Create(doc =>
        {
            doc.Page(pagina =>
            {
                Configurar(pagina);
                pagina.Content().Column(col =>
                {
                    col.Spacing(16);
                    if (capa is not null) AdicionarImagem(col.Item(), capa);
                    col.Item().PaddingTop(20).Text(curso.Titulo).FontSize(28).Bold();
                    col.Item().Text(curso.Descricao).FontSize(13).FontColor(EstiloPdf.Suave);
                    if (objetivos.Count > 0)
                    {
                        col.Item().PaddingTop(12).Text("Ao final você vai").FontSize(14).SemiBold();
                        foreach (var o in objetivos) Marcador(col.Item(), o);
                    }
                });
            });

            doc.Page(pagina =>
            {
                Configurar(pagina);
                pagina.Content().Column(col =>
                {
                    col.Spacing(10);
                    var moduloAtual = 0;
                    foreach (var aula in aulas)
                    {
                        if (aula.ModuloOrdem != moduloAtual)
                        {
                            // Cada módulo começa numa página nova (o primeiro já começa no início desta página).
                            if (moduloAtual != 0) col.Item().PageBreak();
                            moduloAtual = aula.ModuloOrdem;
                            col.Item().Text($"MÓDULO {aula.ModuloOrdem}").FontSize(10).FontColor(EstiloPdf.Verde).SemiBold().LetterSpacing(0.1f);
                            col.Item().Text(aula.ModuloTitulo).FontSize(22).Bold();
                        }

                        col.Item().PaddingTop(18).Text(aula.Titulo).FontSize(16).SemiBold();
                        using var conteudo = JsonDocument.Parse(aula.Conteudo!);
                        foreach (var bloco in conteudo.RootElement.GetProperty("blocos").EnumerateArray())
                            RenderizarBloco(col, bloco, imagens);
                    }
                });
            });
        }).GeneratePdf();
    }

    private static void Configurar(PageDescriptor pagina)
    {
        pagina.Size(PageSizes.A4);
        pagina.Margin(56);
        pagina.DefaultTextStyle(t => t.FontSize(11).LineHeight(1.5f).FontColor(EstiloPdf.Texto));
        pagina.Footer().AlignCenter().Text(t =>
        {
            t.CurrentPageNumber().FontSize(9).FontColor(EstiloPdf.Suave);
        });
    }

    private static void RenderizarBloco(ColumnDescriptor col, JsonElement b, IReadOnlyDictionary<Guid, byte[]> imagens)
    {
        string S(string campo) => b.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        IEnumerable<JsonElement> L(string campo) => b.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];
        static string T(JsonElement e, string campo) => e.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

        switch (S("tipo"))
        {
            case "texto": Markdown(col, S("markdown")); break;
            case "passo_a_passo":
                if (S("titulo").Length > 0) col.Item().Text(S("titulo")).SemiBold();
                var n = 0;
                foreach (var p in L("passos"))
                    col.Item().Row(r =>
                    {
                        r.ConstantItem(24).Text($"{++n}.").FontColor(EstiloPdf.Verde).SemiBold();
                        r.RelativeItem().Text(t => { t.Span(T(p, "titulo") + ". ").SemiBold(); Spans(t, T(p, "descricao")); });
                    });
                break;
            case "lista_materiais":
                col.Item().Text(S("titulo")).SemiBold();
                foreach (var i in L("itens"))
                    Marcador(col.Item(), string.Join(" — ", new[] { T(i, "nome"), T(i, "quantidade"), T(i, "observacao") }.Where(x => x.Length > 0)));
                break;
            case "codigo":
                col.Item().Background(EstiloPdf.Fundo).Border(1).BorderColor(EstiloPdf.Borda).Padding(10)
                    .Text(S("codigo")).FontFamily(Fonts.CourierNew).FontSize(9);
                Markdown(col, S("explicacao"));
                break;
            case "formula":
                col.Item().AlignCenter().Text(S("leitura")).Italic();
                Markdown(col, S("explicacao"));
                break;
            case "exemplo_resolvido":
                col.Item().Text(t => { t.Span("Exemplo. ").SemiBold(); t.Span(S("enunciado")); });
                foreach (var p in L("passos")) Marcador(col.Item(), p.GetString() ?? "");
                col.Item().Text(t => { t.Span("Resposta: ").SemiBold(); t.Span(S("resposta")); });
                break;
            case "exercicio":
                col.Item().Background(EstiloPdf.Fundo).Padding(10).Column(c =>
                {
                    c.Item().Text(t => { t.Span("Exercício. ").SemiBold(); t.Span(S("enunciado")); });
                    foreach (var a in L("alternativas")) Marcador(c.Item(), a.GetString() ?? "");
                    c.Item().PaddingTop(4).Text(t =>
                    {
                        t.DefaultTextStyle(e => e.FontSize(10).FontColor(EstiloPdf.Suave));
                        t.Span("Resposta: ").SemiBold();
                        t.Span(S("resposta"));
                    });
                });
                break;
            case "tabela": Tabela(col, S("titulo"), L("colunas").Select(c => c.GetString() ?? "").ToList(),
                L("linhas").Select(l => l.EnumerateArray().Select(c => c.GetString() ?? "").ToList()).ToList()); break;
            case "atalhos": Tabela(col, "Atalhos", ["Ação", "Windows", "Mac"],
                L("itens").Select(i => new List<string> { T(i, "acao"), T(i, "windows"), T(i, "mac") }).ToList()); break;
            case "vocabulario":
                foreach (var i in L("itens")) col.Item().Text(t => { t.Span(T(i, "termo")).SemiBold(); t.Span($": {T(i, "traducao")}"); });
                break;
            case "pronuncia":
                foreach (var i in L("itens"))
                    col.Item().Text(t =>
                    {
                        t.Span(T(i, "palavra")).SemiBold();
                        t.Span($"  {T(i, "silabas")}");
                        if (T(i, "observacao").Length > 0) t.Span($"  ({T(i, "observacao")})").FontColor(EstiloPdf.Suave);
                    });
                break;
            case "dialogo":
                foreach (var f in L("falas")) col.Item().Text(t => { t.Span($"{T(f, "personagem")}: ").SemiBold(); t.Span(T(f, "texto")); });
                break;
            case "dica": Destaque(col, "Dica", S("texto"), EstiloPdf.Verde); break;
            case "alerta": Destaque(col, S("nivel") == "seguranca" ? "Segurança" : "Atenção", S("texto"), "#F59E0B"); break;
            case "diagrama":
                col.Item().Text($"[Diagrama] {S("legenda")} — disponível na versão online do curso.").FontSize(10).Italic().FontColor(EstiloPdf.Suave);
                break;
            case "imagem":
                if (Guid.TryParse(S("arquivo_id"), out var id) && imagens.TryGetValue(id, out var bytes))
                {
                    AdicionarImagem(col.Item(), bytes);
                    col.Item().AlignCenter().Text(S("legenda")).FontSize(9).FontColor(EstiloPdf.Suave);
                }
                break;
            case "resumo":
                col.Item().Border(1).BorderColor(EstiloPdf.Borda).Padding(12).Column(c =>
                {
                    c.Item().Text("Resumo").SemiBold();
                    foreach (var p in L("pontos")) Marcador(c.Item(), p.GetString() ?? "");
                    if (S("gancho").Length > 0) c.Item().PaddingTop(4).Text(S("gancho")).Italic().FontColor(EstiloPdf.Suave);
                });
                break;
            case "checklist":
                // A caixinha é desenhada (borda), não um caractere: não depende da fonte.
                foreach (var i in L("itens"))
                    col.Item().Row(r =>
                    {
                        r.ConstantItem(18).PaddingTop(3).Width(10).Height(10).Border(1).BorderColor(EstiloPdf.Suave);
                        r.RelativeItem().Text(t => Spans(t, i.GetString() ?? ""));
                    });
                break;
        }
    }

    /// <summary>Markdown simples: subtítulos (##), listas (- / 1.), parágrafos e **negrito**.</summary>
    private static void Markdown(ColumnDescriptor col, string markdown)
    {
        foreach (var linha in markdown.Replace("\r\n", "\n").Split('\n').Select(l => l.TrimEnd()))
        {
            if (linha.Length == 0) continue;
            if (linha.StartsWith('#')) col.Item().PaddingTop(6).Text(linha.TrimStart('#', ' ')).FontSize(13).SemiBold();
            else if (linha.StartsWith("- ") || linha.StartsWith("* ")) Marcador(col.Item(), linha[2..]);
            else if (ItemNumerado().IsMatch(linha)) col.Item().PaddingLeft(12).Text(t => Spans(t, linha));
            else col.Item().Text(t => Spans(t, linha));
        }
    }

    private static void Spans(TextDescriptor t, string texto)
    {
        var partes = texto.Split("**");
        for (var i = 0; i < partes.Length; i++)
        {
            var limpo = partes[i].Replace("`", "").Replace("*", "").Replace("_", "");
            if (i % 2 == 1) t.Span(limpo).SemiBold();
            else t.Span(limpo);
        }
    }

    private static void Marcador(IContainer item, string texto) =>
        item.PaddingLeft(4).Row(r =>
        {
            r.ConstantItem(14).Text("•").FontColor(EstiloPdf.Verde);
            r.RelativeItem().Text(t => Spans(t, texto));
        });

    private static void Destaque(ColumnDescriptor col, string titulo, string texto, string cor) =>
        col.Item().BorderLeft(3).BorderColor(cor).Background(EstiloPdf.Fundo).Padding(10).Column(c =>
        {
            c.Item().Text(titulo).FontSize(10).SemiBold().FontColor(cor);
            c.Item().Text(t => Spans(t, texto));
        });

    private static void Tabela(ColumnDescriptor col, string titulo, List<string> colunas, List<List<string>> linhas)
    {
        if (colunas.Count == 0) return;
        if (titulo.Length > 0) col.Item().Text(titulo).SemiBold();
        col.Item().Table(tabela =>
        {
            tabela.ColumnsDefinition(c => { foreach (var _ in colunas) c.RelativeColumn(); });
            foreach (var c in colunas)
                tabela.Cell().BorderBottom(1).BorderColor(EstiloPdf.Borda).Padding(4).Text(c).FontSize(9).SemiBold().FontColor(EstiloPdf.Suave);
            foreach (var linha in linhas)
                for (var i = 0; i < colunas.Count; i++)
                    tabela.Cell().BorderBottom(1).BorderColor(EstiloPdf.Borda).Padding(4).Text(i < linha.Count ? linha[i] : "").FontSize(9);
        });
    }

    private static void AdicionarImagem(IContainer item, byte[] bytes)
    {
        if (bytes.Length > 4 && bytes[0] == '<') item.MaxHeight(260).Svg(System.Text.Encoding.UTF8.GetString(bytes)).FitArea();
        else item.MaxHeight(260).AlignCenter().Image(bytes).FitArea();
    }

    private async Task<byte[]?> LerImagem(Guid? arquivoId, CancellationToken ct)
    {
        if (arquivoId is not { } id || await arquivos.Obter(id, ct) is not { Status: "pronto" } arquivo) return null;
        await using var conteudo = await arquivos.AbrirConteudo(arquivo, ct);
        if (conteudo is null) return null;
        using var memoria = new MemoryStream();
        await conteudo.CopyToAsync(memoria, ct);
        return memoria.ToArray();
    }

    private static IEnumerable<Guid> IdsImagens(string conteudo)
    {
        using var json = JsonDocument.Parse(conteudo);
        return json.RootElement.GetProperty("blocos").EnumerateArray()
            .Where(b => b.TryGetProperty("arquivo_id", out _))
            .Select(b => Guid.TryParse(b.GetProperty("arquivo_id").GetString(), out var id) ? id : Guid.Empty)
            .Where(id => id != Guid.Empty)
            .ToList();
    }

    [GeneratedRegex(@"^\d+\.\s")] private static partial Regex ItemNumerado();
}
