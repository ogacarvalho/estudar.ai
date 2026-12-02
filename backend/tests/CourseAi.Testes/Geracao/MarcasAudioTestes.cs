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

public class NarracaoLeituraTestes
{
    private static readonly JsonElement Conteudo = JsonDocument.Parse("""
        { "blocos": [
          { "tipo": "texto", "markdown": "Na imigração, seja breve." },
          { "tipo": "dialogo", "falas": [ { "personagem": "Ana", "texto": "I'm here for vacation.", "traducao": "Estou de férias.", "leitura": "Áim rír for veiquêichan." } ] },
          { "tipo": "vocabulario", "itens": [ { "termo": "passport", "traducao": "passaporte", "leitura": "péspórt" }, { "termo": "visa", "traducao": "visto", "leitura": null } ] }
        ] }
        """).RootElement;

    [Fact]
    public void Fala_estrangeira_e_narrada_pela_leitura_e_a_traducao_em_portugues()
    {
        var textos = Narracao.TrechosPorBloco("Aula", Conteudo).Select(t => t.Texto).ToList();
        Assert.Contains("Ana: Áim rír for veiquêichan.", textos);
        Assert.Contains("Estou de férias.", textos);
        Assert.DoesNotContain(textos, t => t.Contains("I'm here"));
    }

    [Fact]
    public void Sem_leitura_usa_o_proprio_termo()
    {
        var textos = Narracao.TrechosPorBloco("Aula", Conteudo).Select(t => t.Texto).ToList();
        Assert.Contains("péspórt: passaporte.", textos);
        Assert.Contains("visa: visto.", textos);
    }
}

public class LeituraDoItemTestes
{
    private const string Conteudo = """
        { "blocos": [
          { "tipo": "texto", "markdown": "Oi" },
          { "tipo": "vocabulario", "itens": [ { "termo": "hola", "leitura": " ôla ", "traducao": "oi" }, { "termo": "sí", "leitura": null, "traducao": "sim" } ] },
          { "tipo": "dialogo", "falas": [ { "personagem": "Ana", "texto": "Gracias", "leitura": "Grássias" } ] }
        ] }
        """;

    [Theory]
    [InlineData(1, 0, "ôla")]
    [InlineData(2, 0, "Grássias")]
    [InlineData(1, 1, null)]   // sem leitura: sem áudio
    [InlineData(0, 0, null)]   // bloco sem itens
    [InlineData(1, 5, null)]   // fora da lista
    [InlineData(9, 0, null)]   // fora da aula
    public void Acha_a_leitura_pela_posicao(int bloco, int item, string? esperado) =>
        Assert.Equal(esperado, CourseAi.Geracao.Audio.ServicoAudio.LeituraDoItem(Conteudo, bloco, item));
}
