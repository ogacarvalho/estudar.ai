using System.Text.Json;
using CourseAi.Geracao.Blocos;
using CourseAi.Infra.Armazenamento;
using CourseAi.Infra.Tts;
using Dapper;
using Npgsql;

namespace CourseAi.Geracao.Audio;

/// <summary>Áudio das aulas (Kokoro → WAV por trecho → Opus) e audiolivro (junção das aulas).</summary>
public sealed class ServicoAudio(
    NpgsqlDataSource dataSource, ClienteKokoro kokoro, Ffmpeg ffmpeg, RepositorioArquivos arquivos, ILogger<ServicoAudio> logger)
{
    private sealed record AulaAudio(Guid Id, string Titulo, string? Conteudo, Guid? AudioArquivoId, Guid CursoId);

    /// <summary>Gera o áudio da aula se ainda não existir. Devolve o id do arquivo.</summary>
    public async Task<Guid> GarantirAudioAula(Guid aulaId, CancellationToken ct)
    {
        AulaAudio aula;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            aula = await conexao.QuerySingleAsync<AulaAudio>("""
                SELECT a.id, a.titulo, a.conteudo_json::text AS conteudo, a.audio_arquivo_id, m.curso_id
                FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id WHERE a.id = @aulaId
                """, new { aulaId });
        }

        if (aula.AudioArquivoId is { } existente && (await arquivos.Obter(existente, ct))?.Status == "pronto")
            return existente;
        if (aula.Conteudo is null)
            throw new InvalidOperationException("A aula ainda não tem conteúdo para narrar.");

        using var documento = JsonDocument.Parse(aula.Conteudo);
        var trechos = Narracao.Trechos(aula.Titulo, documento.RootElement);

        var pasta = Directory.CreateTempSubdirectory("courseai-audio-");
        try
        {
            // Um WAV por trecho: o Kokoro lida melhor com textos curtos e uma falha não perde a aula inteira.
            var wavs = new List<string>();
            for (var i = 0; i < trechos.Count; i++)
            {
                var wav = Path.Combine(pasta.FullName, $"{i:D4}.wav");
                await File.WriteAllBytesAsync(wav, await kokoro.Sintetizar(trechos[i], ct), ct);
                wavs.Add(wav);
            }

            var saida = Path.Combine(pasta.FullName, "aula.ogg");
            await ffmpeg.ConcatenarParaOpus(wavs, saida, ct);

            Guid arquivoId;
            await using (var conexao = await dataSource.OpenConnectionAsync(ct))
                arquivoId = await RepositorioArquivos.CriarPendente(conexao, TiposArquivo.AudioAula, aula.CursoId, null);

            await using (var conteudo = File.OpenRead(saida))
                await arquivos.SalvarConteudo(arquivoId, TiposArquivo.AudioAula, "ogg", "audio/ogg", conteudo, "kokoro", ct: ct);

            await using (var conexao = await dataSource.OpenConnectionAsync(ct))
                await conexao.ExecuteAsync("UPDATE courseai.aula SET audio_arquivo_id = @ArquivoId WHERE id = @AulaId",
                    new { ArquivoId = arquivoId, AulaId = aulaId });

            logger.LogInformation("Áudio da aula {Aula}: {Trechos} trechos", aulaId, trechos.Count);
            return arquivoId;
        }
        finally
        {
            pasta.Delete(recursive: true);
        }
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
