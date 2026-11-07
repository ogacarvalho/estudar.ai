using System.Text.Json;
using CourseAi.Geracao.Audio;
using CourseAi.Geracao.Blocos;

namespace CourseAi.Testes.Geracao;

public class MarcasAudioTestes
{
    private static byte[] Wav(int bytesPorSegundo, int bytesDados, bool tamanhoZerado = false)
    {
        using var ms = new MemoryStream();
        using var w = new BinaryWriter(ms);
        w.Write("RIFF"u8); w.Write(36 + bytesDados); w.Write("WAVE"u8);
        w.Write("fmt "u8); w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(bytesPorSegundo / 2); w.Write(bytesPorSegundo); w.Write((short)2); w.Write((short)16);
        w.Write("data"u8); w.Write(tamanhoZerado ? 0 : bytesDados); w.Write(new byte[bytesDados]);
        return ms.ToArray();
    }

    [Fact]
    public void Duracao_vem_do_cabecalho()
    {
        Assert.Equal(1.5, DuracaoWav.Segundos(Wav(48000, 72000)), 3);
    }

    [Fact]
    public void Duracao_usa_tamanho_real_quando_data_vem_zerado()
    {
        Assert.Equal(2.0, DuracaoWav.Segundos(Wav(48000, 96000, tamanhoZerado: true)), 3);
    }

    [Fact]
    public void Arquivo_invalido_tem_duracao_zero()
    {
        Assert.Equal(0, DuracaoWav.Segundos([1, 2, 3]));
    }

    [Fact]
    public void Trechos_carregam_o_indice_do_bloco()
    {
        var conteudo = JsonDocument.Parse("""
            {"blocos":[{"tipo":"texto","markdown":"Olá"},{"tipo":"imagem","legenda":""},{"tipo":"vocabulario","itens":[{"termo":"a","traducao":"b"},{"termo":"c","traducao":"d"}]}]}
            """).RootElement;
        var trechos = Narracao.TrechosPorBloco("Título", conteudo);
        Assert.Equal([-1, 0, 2, 2], trechos.Select(t => t.Bloco));
    }
}
