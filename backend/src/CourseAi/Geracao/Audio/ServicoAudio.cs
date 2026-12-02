using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CourseAi.Geracao.Blocos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using Microsoft.Extensions.Options;
using CourseAi.Infra.Armazenamento;
using CourseAi.Infra.Tts;
using Dapper;
using Npgsql;

namespace CourseAi.Geracao.Audio;

/// <summary>Início (em segundos) de um bloco dentro do áudio da aula. Bloco -1 é o título.</summary>
public sealed record MarcaAudio(double Inicio, int Bloco);

/// <summary>Duração de um WAV PCM pelo cabeçalho (o Kokoro pode mandar o tamanho do "data" zerado, então usa o tamanho real).</summary>
public static class DuracaoWav
{
    public static double Segundos(byte[] wav)
    {
        if (wav.Length < 44 || wav[0] != 'R' || wav[1] != 'I' || wav[2] != 'F' || wav[3] != 'F') return 0;
        var bytesPorSegundo = 0;
        var posicao = 12;
        while (posicao + 8 <= wav.Length)
        {
            var id = System.Text.Encoding.ASCII.GetString(wav, posicao, 4);
            var tamanho = BitConverter.ToInt32(wav, posicao + 4);
            if (id == "fmt ") bytesPorSegundo = BitConverter.ToInt32(wav, posicao + 16);
            if (id == "data")
            {
                var dados = wav.Length - (posicao + 8);
                if (tamanho > 0 && tamanho <= dados) dados = tamanho;
                return bytesPorSegundo > 0 ? (double)dados / bytesPorSegundo : 0;
            }
            if (tamanho < 0) break;
            posicao += 8 + tamanho + (tamanho % 2);
        }
        return 0;
    }
}

/// <summary>Áudio das aulas (Kokoro → WAV por trecho → Opus) e audiolivro (junção das aulas).</summary>
public sealed class ServicoAudio(
    NpgsqlDataSource dataSource, ClienteKokoro kokoro, Ffmpeg ffmpeg, RepositorioArquivos arquivos, IArmazenamento armazenamento,
    IClienteIa ia, ServicoOrcamento orcamento, IOptions<OpcoesIa> opcoes, IOptions<OpcoesTts> opcoesTts, ILogger<ServicoAudio> logger)
{
    /// <summary>
    /// A "leitura" de um item de vocabulário, pronúncia ou diálogo (como a voz lê o termo estrangeiro), pela posição
    /// na aula. Só o que o redator escreveu na aula vira áudio: o endpoint nunca sintetiza texto livre.
    /// </summary>
    public static string? LeituraDoItem(string conteudoJson, int bloco, int item)
    {
        using var documento = JsonDocument.Parse(conteudoJson);
        var blocos = documento.RootElement.GetProperty("blocos");
        if (bloco < 0 || bloco >= blocos.GetArrayLength()) return null;
        var b = blocos[bloco];
        var lista = b.TryGetProperty("tipo", out var tipo) ? tipo.GetString() switch
        {
            "vocabulario" or "pronuncia" => "itens",
            "dialogo" => "falas",
            _ => null,
        } : null;
        if (lista is null || !b.TryGetProperty(lista, out var itens) || itens.ValueKind != JsonValueKind.Array
            || item < 0 || item >= itens.GetArrayLength()) return null;
        return itens[item].TryGetProperty("leitura", out var l) && l.ValueKind == JsonValueKind.String
               && l.GetString() is { Length: > 0 } leitura ? leitura.Trim() : null;
    }

    /// <summary>
    /// Áudio curto de uma leitura (botão "ouvir" e amostra das vozes), na voz pedida. Fica guardado pelo conteúdo (voz,
    /// velocidade e texto): a mesma palavra em outra aula ou curso reaproveita o arquivo. Custo: só o Kokoro local, na
    /// primeira vez.
    /// </summary>
    public async Task<string> AudioDaLeitura(string leitura, string voz, CancellationToken ct)
    {
        var tts = opcoesTts.Value;
        var chave = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{voz}|{tts.Velocidade}|{leitura}")));
        var caminho = $"leituras/{chave[..2]}/{chave}.ogg";
        var fisico = armazenamento.CaminhoFisico(caminho);
        if (File.Exists(fisico)) return fisico;

        var pasta = Directory.CreateTempSubdirectory("courseai-leitura-");
        try
        {
            var wav = Path.Combine(pasta.FullName, "leitura.wav");
            await File.WriteAllBytesAsync(wav, await kokoro.Sintetizar(leitura, voz, ct), ct);
            var ogg = Path.Combine(pasta.FullName, "leitura.ogg");
            await ffmpeg.ConcatenarParaOpus([wav], ogg, ct);
            await using (var conteudo = File.OpenRead(ogg))
                await armazenamento.Salvar(caminho, conteudo, ct);
            return fisico;
        }
        finally
        {
            pasta.Delete(recursive: true);
        }
    }

    private sealed record AulaAudio(Guid Id, string Titulo, string? Conteudo, Guid? AudioArquivoId, Guid CursoId, string? IdiomaAlvo, string? Voz);

    /// <summary>Gera o áudio da aula se ainda não existir. Devolve o id do arquivo.</summary>
    public async Task<Guid> GarantirAudioAula(Guid aulaId, CancellationToken ct)
    {
        AulaAudio aula;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            aula = await conexao.QuerySingleAsync<AulaAudio>("""
                SELECT a.id, a.titulo, a.conteudo_json::text AS conteudo, a.audio_arquivo_id, m.curso_id,
                       c.roteiro_json->>'idioma_alvo' AS idioma_alvo, c.voz
                FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id JOIN courseai.curso c ON c.id = m.curso_id
                WHERE a.id = @aulaId
                """, new { aulaId });
        }

        if (aula.AudioArquivoId is { } existente && (await arquivos.Obter(existente, ct))?.Status == "pronto")
            return existente;
        if (aula.Conteudo is null)
            throw new InvalidOperationException("A aula ainda não tem conteúdo para narrar.");

        var trechos = await RoteiroFalado(aula, ct);
        var voz = opcoesTts.Value.VozDoCurso(aula.Voz);

        var pasta = Directory.CreateTempSubdirectory("courseai-audio-");
        try
        {
            // Um WAV por trecho: o Kokoro lida melhor com textos curtos e uma falha não perde a aula inteira.
            // Guarda em que segundo começa cada bloco: o front desfoca o resto enquanto o bloco é lido.
            var wavs = new List<string>();
            var marcas = new List<MarcaAudio>();
            var tempo = 0d;
            for (var i = 0; i < trechos.Count; i++)
            {
                var wav = Path.Combine(pasta.FullName, $"{i:D4}.wav");
                var bytes = await kokoro.Sintetizar(trechos[i].Texto, voz, ct);
                await File.WriteAllBytesAsync(wav, bytes, ct);
                wavs.Add(wav);
                if (marcas.Count == 0 || marcas[^1].Bloco != trechos[i].Bloco)
                    marcas.Add(new MarcaAudio(Math.Round(tempo, 2), trechos[i].Bloco));
                tempo += DuracaoWav.Segundos(bytes);
            }

            var saida = Path.Combine(pasta.FullName, "aula.ogg");
            await ffmpeg.ConcatenarParaOpus(wavs, saida, ct);

            Guid arquivoId;
            await using (var conexao = await dataSource.OpenConnectionAsync(ct))
                arquivoId = await RepositorioArquivos.CriarPendente(conexao, TiposArquivo.AudioAula, aula.CursoId, null);

            await using (var conteudo = File.OpenRead(saida))
                await arquivos.SalvarConteudo(arquivoId, TiposArquivo.AudioAula, "ogg", "audio/ogg", conteudo, "kokoro", ct: ct);

            await using (var conexao = await dataSource.OpenConnectionAsync(ct))
                await conexao.ExecuteAsync("UPDATE courseai.aula SET audio_arquivo_id = @ArquivoId, audio_marcas = @Marcas::jsonb WHERE id = @AulaId",
                    new { ArquivoId = arquivoId, AulaId = aulaId, Marcas = JsonSerializer.Serialize(marcas, JsonSerializerOptions.Web) });

            logger.LogInformation("Áudio da aula {Aula}: {Trechos} trechos", aulaId, trechos.Count);
            return arquivoId;
        }
        finally
        {
            pasta.Delete(recursive: true);
        }
    }

    /// <summary>
    /// O que a voz vai ler. O locutor (IA barata) reescreve a aula para ser ouvida; se ele falhar, a aula não fica
    /// sem áudio: usa a narração derivada dos blocos, como antes. O custo entra no curso, mas não é barrado pelo
    /// orçamento (é um centésimo de centavo e o áudio é gerado uma vez só por aula).
    /// </summary>
    private async Task<IReadOnlyList<(string Texto, int Bloco)>> RoteiroFalado(AulaAudio aula, CancellationToken ct)
    {
        using var documento = JsonDocument.Parse(aula.Conteudo!);
        var blocos = documento.RootElement.GetProperty("blocos");
        try
        {
            var resposta = await ia.GerarJson(PromptLocutor.Chamada(
                aula.CursoId, aula.Id, aula.Titulo, PromptLocutor.BlocosNumerados(blocos), aula.IdiomaAlvo, opcoes.Value), ct);
            await orcamento.Registrar(aula.CursoId, Etapas.Locutor, resposta, ct);
            var falado = PromptLocutor.Ler(resposta.Json, blocos.GetArrayLength());
            if (falado.Count > 0)
                return falado.Select(t => (t.Texto, t.Bloco)).ToList();
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Locutor falhou na aula {Aula}; usando a narração dos blocos", aula.Id);
        }
        return Narracao.TrechosPorBloco(aula.Titulo, documento.RootElement);
    }

    /// <summary>Junta os áudios de todas as aulas (gerando os que faltam) num único arquivo.</summary>
    public async Task GerarAudiolivro(Guid arquivoId, Guid cursoId, CancellationToken ct)
    {
        List<Guid> aulas;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            aulas = (await conexao.QueryAsync<Guid>("""
                SELECT a.id FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
                WHERE m.curso_id = @cursoId ORDER BY m.ordem, a.ordem
                """, new { cursoId })).ToList();
        }

        var pasta = Directory.CreateTempSubdirectory("courseai-audiolivro-");
        try
        {
            // Todas as aulas usam o mesmo formato (Opus mono), então o ffmpeg junta os arquivos direto.
            var partes = new List<string>();
            foreach (var aulaId in aulas)
            {
                var audio = await arquivos.Obter(await GarantirAudioAula(aulaId, ct), ct);
                partes.Add(arquivos.CaminhoFisico(audio!));
            }

            var saida = Path.Combine(pasta.FullName, "audiolivro.ogg");
            await ffmpeg.ConcatenarParaOpus(partes, saida, ct);
            await using var conteudo = File.OpenRead(saida);
            await arquivos.SalvarConteudo(arquivoId, TiposArquivo.Audiolivro, "ogg", "audio/ogg", conteudo, "kokoro", ct: ct);
        }
        finally
        {
            pasta.Delete(recursive: true);
        }
    }
}
