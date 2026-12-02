using System.Globalization;

namespace CourseAi.Infra.Pdf;

/// <summary>
/// As cores de um curso no PDF, tiradas da capa: a capa já segue o estilo visual do curso (identidade visual do
/// roteiro), então a cor dominante dela combina com todas as ilustrações. Cálculo de design, sem IA e sem custo.
/// </summary>
/// <param name="Destaque">Cor de rótulos, números e marcadores: escura o bastante para texto sobre branco (contraste AA).</param>
/// <param name="Escuro">Fundo da capa e da contracapa, com texto branco por cima.</param>
/// <param name="Claro">Fundo das caixas (dica, resumo, exercício).</param>
/// <param name="Borda">Linhas e bordas suaves no tom do curso.</param>
/// <param name="SobreEscuro">Texto secundário sobre o fundo escuro.</param>
public sealed record PaletaCurso(string Destaque, string Escuro, string Claro, string Borda, string SobreEscuro)
{
    /// <summary>Verde da plataforma, para capas sem cor marcante (preto e branco, tons de cinza) ou sem capa.</summary>
    public static PaletaCurso Padrao { get; } = DoMatiz(160, 0.7);

    /// <summary>
    /// Escolhe o matiz dominante entre os pixels com cor (RGB, 3 bytes por pixel). Pixels quase pretos, claros
    /// (fundo) ou acinzentados não votam; os de cor mais viva votam mais.
    /// </summary>
    public static PaletaCurso DosPixels(ReadOnlySpan<byte> rgb)
    {
        const int faixas = 36;   // faixas de 10°
        var votos = new double[faixas];
        var seno = new double[faixas];
        var cosseno = new double[faixas];
        var saturacao = new double[faixas];
        var pixels = rgb.Length / 3;
        if (pixels == 0) return Padrao;

        for (var i = 0; i + 2 < rgb.Length; i += 3)
        {
            var (h, s, l) = ParaHsl(rgb[i], rgb[i + 1], rgb[i + 2]);
            // O voto é o croma (quanto a cor é viva para o olho), não a saturação HSL, que conta um bege pastel como
            // saturado. Tons muito claros ficam de fora: são céu, névoa e fundo, não a cor que marca a ilustração.
            var croma = (Math.Max(rgb[i], Math.Max(rgb[i + 1], rgb[i + 2])) - Math.Min(rgb[i], Math.Min(rgb[i + 1], rgb[i + 2]))) / 255d;
            if (croma < 0.1 || l < 0.1 || l > 0.72) continue;
            var peso = croma;
            var faixa = (int)(h / 360 * faixas) % faixas;
            votos[faixa] += peso;
            seno[faixa] += Math.Sin(h * Math.PI / 180) * peso;
            cosseno[faixa] += Math.Cos(h * Math.PI / 180) * peso;
            saturacao[faixa] += s * peso;
        }

        // A faixa vencedora conta com as vizinhas (um verde-musgo espalhado em duas faixas não perde para um detalhe).
        var melhor = -1;
        var melhorVoto = 0d;
        for (var f = 0; f < faixas; f++)
        {
            var voto = votos[f] + 0.5 * (votos[(f + 1) % faixas] + votos[(f + faixas - 1) % faixas]);
            if (voto > melhorVoto) (melhor, melhorVoto) = (f, voto);
        }
        // Quase nada com cor (equivale a ~4% da imagem com croma médio): a capa é neutra.
        if (melhor < 0 || melhorVoto < pixels * 0.04 * 0.2) return Padrao;

        double somaSen = 0, somaCos = 0, somaSat = 0, somaVoto = 0;
        foreach (var f in (int[])[(melhor + faixas - 1) % faixas, melhor, (melhor + 1) % faixas])
        {
            somaSen += seno[f]; somaCos += cosseno[f]; somaSat += saturacao[f]; somaVoto += votos[f];
        }
        var matiz = (Math.Atan2(somaSen, somaCos) * 180 / Math.PI + 360) % 360;
        return DoMatiz(matiz, somaSat / somaVoto);
    }

    /// <summary>Monta a paleta a partir de um matiz e da saturação típica da capa.</summary>
    public static PaletaCurso DoMatiz(double matiz, double saturacaoCapa)
    {
        var s = Math.Clamp(saturacaoCapa, 0.4, 0.72);
        // Destaque: o tom mais claro (mais vivo) que ainda passa no contraste AA (4,5:1) sobre branco.
        var l = 0.5;
        while (l > 0.2 && Contraste(ParaRgb(matiz, s, l), (255, 255, 255)) < 4.6) l -= 0.01;
        return new PaletaCurso(
            Destaque: Hex(ParaRgb(matiz, s, l)),
            Escuro: Hex(ParaRgb(matiz, Math.Min(s, 0.45), 0.15)),
            Claro: Hex(ParaRgb(matiz, Math.Min(s, 0.5), 0.955)),
            Borda: Hex(ParaRgb(matiz, Math.Min(s, 0.3), 0.85)),
            SobreEscuro: Hex(ParaRgb(matiz, Math.Min(s, 0.35), 0.8)));
    }

    private static (double H, double S, double L) ParaHsl(byte r8, byte g8, byte b8)
    {
        double r = r8 / 255d, g = g8 / 255d, b = b8 / 255d;
        var max = Math.Max(r, Math.Max(g, b));
        var min = Math.Min(r, Math.Min(g, b));
        var l = (max + min) / 2;
        if (max - min < 1e-6) return (0, 0, l);
        var d = max - min;
        var s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        var h = max == r ? (g - b) / d + (g < b ? 6 : 0) : max == g ? (b - r) / d + 2 : (r - g) / d + 4;
        return (h * 60, s, l);
    }

    private static (byte R, byte G, byte B) ParaRgb(double h, double s, double l)
    {
        double Canal(double n)
        {
            var k = (n + h / 30) % 12;
            var a = s * Math.Min(l, 1 - l);
            return l - a * Math.Max(-1, Math.Min(Math.Min(k - 3, 9 - k), 1));
        }
        return ((byte)Math.Round(Canal(0) * 255), (byte)Math.Round(Canal(8) * 255), (byte)Math.Round(Canal(4) * 255));
    }

    /// <summary>Contraste WCAG entre duas cores.</summary>
    public static double Contraste((byte R, byte G, byte B) a, (byte R, byte G, byte B) b)
    {
        static double Luminancia((byte R, byte G, byte B) c)
        {
            static double Linear(byte v) { var x = v / 255d; return x <= 0.03928 ? x / 12.92 : Math.Pow((x + 0.055) / 1.055, 2.4); }
            return 0.2126 * Linear(c.R) + 0.7152 * Linear(c.G) + 0.0722 * Linear(c.B);
        }
        var (la, lb) = (Luminancia(a), Luminancia(b));
        return (Math.Max(la, lb) + 0.05) / (Math.Min(la, lb) + 0.05);
    }

    public static (byte R, byte G, byte B) DeHex(string hex) => (
        byte.Parse(hex.AsSpan(1, 2), NumberStyles.HexNumber),
        byte.Parse(hex.AsSpan(3, 2), NumberStyles.HexNumber),
        byte.Parse(hex.AsSpan(5, 2), NumberStyles.HexNumber));

    private static string Hex((byte R, byte G, byte B) c) => $"#{c.R:X2}{c.G:X2}{c.B:X2}";
}
