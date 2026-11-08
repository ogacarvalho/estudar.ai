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

public class NarracaoIdiomaTestes
{
    private static readonly System.Text.Json.JsonElement Conteudo = System.Text.Json.JsonDocument.Parse("""
        { "blocos": [
          { "tipo": "texto", "markdown": "Na imigração, seja breve." },
          { "tipo": "dialogo", "falas": [ { "personagem": "Ana", "texto": "I'm here for vacation.", "traducao": "Estou de férias." } ] }
        ] }
        """).RootElement;

    [Fact]
    public void Curso_de_idiomas_le_o_estrangeiro_na_voz_do_idioma_e_a_traducao_em_portugues()
    {
        var trechos = CourseAi.Geracao.Blocos.Narracao.TrechosPorBloco("Aula", Conteudo, "en-US");
        Assert.Contains(trechos, t => t.Texto == "I'm here for vacation." && t.Idioma == "en-US");
        Assert.Contains(trechos, t => t.Texto == "Estou de férias." && t.Idioma == null);
    }

    [Fact]
    public void Curso_comum_fica_todo_em_portugues()
    {
        Assert.All(CourseAi.Geracao.Blocos.Narracao.TrechosPorBloco("Aula", Conteudo), t => Assert.Null(t.Idioma));
    }

    [Theory]
    [InlineData("en-US", "af_heart")]
    [InlineData("en-AU", "af_heart")]
    [InlineData("es", "ef_dora")]
    [InlineData(null, "pf_dora")]
    public void Voz_por_idioma(string? idioma, string voz) =>
        Assert.Equal(voz, new CourseAi.Infra.Tts.OpcoesTts().VozPara(idioma));
}
