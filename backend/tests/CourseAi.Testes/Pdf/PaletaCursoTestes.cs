using CourseAi.Infra.Pdf;

namespace CourseAi.Testes.Pdf;

public class PaletaCursoTestes
{
    /// <summary>Imagem de teste: <paramref name="fundo"/> em quase tudo e <paramref name="destaque"/> numa parte.</summary>
    private static byte[] Imagem((byte, byte, byte) fundo, (byte, byte, byte) destaque, double parteDestaque, int pixels = 2304)
    {
        var rgb = new byte[pixels * 3];
        for (var i = 0; i < pixels; i++)
        {
            var (r, g, b) = i < pixels * parteDestaque ? destaque : fundo;
            (rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) = (r, g, b);
        }
        return rgb;
    }

    private static double Matiz(string hex)
    {
        var (r, g, b) = PaletaCurso.DeHex(hex);
        var max = Math.Max(r, Math.Max(g, b)); var min = Math.Min(r, Math.Min(g, b)); double d = max - min;
        var h = max == r ? (g - b) / d % 6 : max == g ? (b - r) / d + 2 : (r - g) / d + 4;
        return (h * 60 + 360) % 360;
    }

    [Fact]
    public void Ceu_claro_nao_vence_a_cor_viva_da_ilustracao()
    {
        // Céu creme ocupando 70% (como a capa do track day) e um verde vivo no resto.
        var paleta = PaletaCurso.DosPixels(Imagem((236, 226, 200), (40, 130, 80), 0.3));
        Assert.InRange(Matiz(paleta.Destaque), 130, 160);
    }

    [Fact]
    public void Capa_em_tons_de_cinza_usa_a_cor_padrao()
    {
        Assert.Equal(PaletaCurso.Padrao, PaletaCurso.DosPixels(Imagem((120, 120, 120), (30, 30, 30), 0.5)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(55)]
    [InlineData(200)]
    [InlineData(280)]
    public void Destaque_tem_contraste_de_texto_sobre_branco(double matiz)
    {
        var paleta = PaletaCurso.DoMatiz(matiz, 0.8);
        Assert.True(PaletaCurso.Contraste(PaletaCurso.DeHex(paleta.Destaque), (255, 255, 255)) >= 4.5);
        Assert.True(PaletaCurso.Contraste(PaletaCurso.DeHex(paleta.Escuro), (255, 255, 255)) >= 7);
    }
}
