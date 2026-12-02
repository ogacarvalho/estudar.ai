using System.Diagnostics;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace CourseAi.Infra.Pdf;

public sealed class OpcoesPdf
{
    public const string Secao = "Pdf";

    /// <summary>
    /// Pasta do mermaid-cli (backend/ferramentas/mermaid, com "npm install"). Caminho relativo é procurado a partir da
    /// pasta atual e das pastas acima do executável. O puppeteer.json da pasta aponta o navegador (Chrome/Chromium).
    /// </summary>
    public string PastaMermaid { get; set; } = "ferramentas/mermaid";

    /// <summary>Tempo máximo para desenhar um diagrama; passou disso, o PDF usa a legenda numa caixa.</summary>
    public int TempoMaximoSegundos { get; set; } = 40;
}

/// <summary>
/// Desenha os diagramas Mermaid do curso em PNG para o PDF, com o mesmo tema do site e a cor do curso. O Mermaid só
/// existe no navegador, então roda o mermaid-cli (Chrome sem janela). Se falhar, devolve null e o PDF mostra a legenda.
/// </summary>
public sealed class DesenhistaMermaid(IOptions<OpcoesPdf> opcoes, ILogger<DesenhistaMermaid> logger)
{
    private string? pasta;

    public async Task<byte[]?> Desenhar(string mermaid, PaletaCurso paleta, CancellationToken ct)
    {
        var raiz = pasta ??= AcharPasta(opcoes.Value.PastaMermaid);
        if (raiz is null)
        {
            logger.LogWarning("mermaid-cli não encontrado em {Pasta}: diagramas do PDF saem só com a legenda", opcoes.Value.PastaMermaid);
            return null;
        }

        var temporaria = Directory.CreateTempSubdirectory("courseai-mermaid-");
        try
        {
            var entrada = Path.Combine(temporaria.FullName, "diagrama.mmd");
            var saida = Path.Combine(temporaria.FullName, "diagrama.png");
            var config = Path.Combine(temporaria.FullName, "config.json");
            await File.WriteAllTextAsync(entrada, mermaid, ct);
            await File.WriteAllTextAsync(config, Configuracao(paleta), ct);

            var info = new ProcessStartInfo(Path.Combine(raiz, "node_modules", ".bin", "mmdc"))
                { RedirectStandardError = true, RedirectStandardOutput = true, UseShellExecute = false };
            foreach (var a in (string[])["-p", Path.Combine(raiz, "puppeteer.json"), "-c", config, "-i", entrada, "-o", saida,
                         "-s", "3", "-b", "white", "-q"])
                info.ArgumentList.Add(a);

            using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
            limite.CancelAfter(TimeSpan.FromSeconds(opcoes.Value.TempoMaximoSegundos));
            using var processo = Process.Start(info) ?? throw new InvalidOperationException("Não foi possível iniciar o mermaid-cli.");
            try
            {
                var saidaPadrao = processo.StandardOutput.ReadToEndAsync(limite.Token);
                var erros = await processo.StandardError.ReadToEndAsync(limite.Token);
                await saidaPadrao;
                await processo.WaitForExitAsync(limite.Token);
                if (processo.ExitCode != 0 || !File.Exists(saida))
                {
                    logger.LogWarning("Diagrama não desenhado ({Codigo}): {Erros}", processo.ExitCode, erros);
                    return null;
                }
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            {
                processo.Kill(entireProcessTree: true);
                logger.LogWarning("Diagrama passou de {Segundos}s e foi abandonado", opcoes.Value.TempoMaximoSegundos);
                return null;
            }
            return await File.ReadAllBytesAsync(saida, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Diagrama não desenhado");
            return null;
        }
        finally
        {
            temporaria.Delete(recursive: true);
        }
    }

    /// <summary>O tema claro do site (renderizadores.ts), com a cor do curso no lugar do verde da plataforma.</summary>
    public static string Configuracao(PaletaCurso p)
    {
        const string texto = "#27272a";
        string[] fatias = [p.Destaque, "#64748b", p.Borda, p.Escuro, "#94a3b8", p.SobreEscuro, "#475569", p.Claro];
        var variaveis = new Dictionary<string, object>
        {
            ["primaryColor"] = p.Claro, ["primaryTextColor"] = "#18181b", ["primaryBorderColor"] = p.Destaque,
            ["lineColor"] = "#6b7280", ["background"] = "#ffffff", ["fontFamily"] = "Lato, Inter, sans-serif", ["fontSize"] = "15px",
            ["pieSectionTextColor"] = "#ffffff", ["pieTitleTextColor"] = texto, ["pieLegendTextColor"] = texto,
            ["pieStrokeColor"] = "#ffffff", ["pieOuterStrokeColor"] = "transparent",
            ["quadrant1Fill"] = p.Claro, ["quadrant2Fill"] = p.Borda, ["quadrant3Fill"] = "#f4f4f5", ["quadrant4Fill"] = "#fafafa",
            ["quadrantPointFill"] = p.Destaque,
            ["xyChart"] = new Dictionary<string, string>
            {
                ["backgroundColor"] = "transparent", ["plotColorPalette"] = $"{p.Destaque}, #64748b, {p.Borda}, #94a3b8",
                ["titleColor"] = texto, ["xAxisLabelColor"] = texto, ["yAxisLabelColor"] = texto,
            },
        };
        for (var i = 0; i < fatias.Length; i++) variaveis[$"pie{i + 1}"] = fatias[i];
        // Linha do tempo e mapa mental: as faixas alternam dois tons claros do curso (o padrão do Mermaid é colorido).
        for (var i = 0; i < 12; i++)
        {
            variaveis[$"cScale{i}"] = i % 2 == 0 ? p.Borda : p.Claro;
            variaveis[$"cScaleLabel{i}"] = "#18181b";
        }
        // Cantos arredondados nas caixas, como no site.
        return JsonSerializer.Serialize(new
        {
            theme = "base",
            themeVariables = variaveis,
            themeCSS = ".node rect, .node polygon { rx: 8px; ry: 8px; } .edgeLabel { background: #ffffff; }",
            flowchart = new { htmlLabels = true, curve = "basis", padding = 14 },
        });
    }

    private static string? AcharPasta(string configurada)
    {
        if (Path.IsPathRooted(configurada)) return Valida(configurada);
        if (Valida(Path.GetFullPath(configurada)) is { } atual) return atual;
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d is not null; d = d.Parent)
            if (Valida(Path.Combine(d.FullName, configurada)) is { } achada) return achada;
        return null;
    }

    private static string? Valida(string caminho) =>
        File.Exists(Path.Combine(caminho, "node_modules", ".bin", "mmdc")) ? caminho : null;
}
