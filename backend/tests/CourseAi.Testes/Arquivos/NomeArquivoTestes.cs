using CourseAi.Features.Arquivos;

namespace CourseAi.Testes.Arquivos;

public class NomeArquivoTestes
{
    [Theory]
    [InlineData("Track day no Nürburgring: pilote o Inferno Verde com segurança", "Track day no Nürburgring - pilote o Inferno Verde com segurança.pdf")]
    [InlineData("Excel/VBA para quem tem pressa?", "ExcelVBA para quem tem pressa.pdf")]
    [InlineData("   ", "curso.pdf")]
    [InlineData(null, "curso.pdf")]
    public void Nome_vem_do_titulo(string? titulo, string esperado) =>
        Assert.Equal(esperado, ArquivosController.NomeArquivo(titulo, "curso", ".pdf"));
}
