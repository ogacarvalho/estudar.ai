using System.Text.Json.Nodes;
using CourseAi.Geracao.Audio;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using CourseAi.Infra.Armazenamento;
using CourseAi.Infra.Imagem;
using CourseAi.Infra.Pdf;
using Dapper;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Fila.Handlers;

/// <summary>Gera o áudio de uma aula com o Kokoro (alvo = aula).</summary>
public sealed class GerarAudioAulaHandler(ServicoAudio audio) : IHandlerJob
{
    public string Tipo => TiposJob.GerarAudioAula;
    public Task Executar(JobDb job, CancellationToken ct) => audio.GarantirAudioAula(job.AlvoId, ct);
    public Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct) => Task.CompletedTask;
}

/// <summary>Prompt enviado ao gerador de imagem: prompt do roteiro/aula + estilo do gênero.</summary>
public static class PromptImagem
{
    public static string Final(string prompt, string estiloGenero) =>
        $"{prompt}\n\nStyle: {estiloGenero}\nNo text, letters or logos in the image.";
}

/// <summary>Gera uma imagem (capa ou de aula). Alvo = arquivo, que já guarda o prompt e o curso.</summary>
public sealed class GerarImagemHandler(
    NpgsqlDataSource dataSource, IGeradorImagem gerador, RepositorioArquivos arquivos,
    ServicoOrcamento orcamento, IOptions<OpcoesImagem> opcoes) : IHandlerJob
{
    public string Tipo => TiposJob.GerarImagem;

    private sealed record Contexto(string EstiloImagem);

    public async Task Executar(JobDb job, CancellationToken ct)
    {
        var arquivo = await arquivos.Obter(job.AlvoId, ct);
        if (arquivo is null || arquivo.Status == "pronto" || arquivo.CursoId is not { } cursoId) return;

        if (!await orcamento.Cabe(cursoId, Etapas.Imagem, ct))
            throw new ErroIaException("Orçamento do curso esgotado para imagens.", permanente: true);

        string estilo;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            // Identidade visual do curso (definida no roteiro); cursos antigos usam o estilo do gênero.
            estilo = await conexao.ExecuteScalarAsync<string>("""
                SELECT coalesce(nullif(c.roteiro_json -> 'identidade_visual' ->> 'estilo', ''), g.estilo_imagem)
                FROM courseai.curso c JOIN courseai.genero g ON g.id = c.genero_id WHERE c.id = @cursoId
                """, new { cursoId }) ?? "";
        }

        await arquivos.MarcarStatus(arquivo.Id, "processando", ct: ct);
        var prompt = PromptImagem.Final(arquivo.Prompt ?? "", estilo);
        // Paisagem também nas aulas: as imagens ocupam a largura do texto (quadradas saíam cortadas).
        var imagem = await gerador.Gerar(prompt, paisagem: true, ct);

        using var conteudo = new MemoryStream(imagem.Bytes);
        await arquivos.SalvarConteudo(arquivo.Id, arquivo.Tipo, imagem.Extensao, imagem.Mime, conteudo, imagem.Provedor, imagem.Custo, ct);
        await orcamento.RegistrarCustoFixo(cursoId, Etapas.Imagem, imagem.Provedor, imagem.Custo, ct);
    }

    public Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct) =>
        arquivos.MarcarStatus(job.AlvoId, "falhou", erro, ct);
}

/// <summary>PDF do curso completo (alvo = arquivo do tipo pdf).</summary>
public sealed class GerarPdfHandler(RepositorioArquivos arquivos, GeradorPdfCurso pdf) : IHandlerJob
{
    public string Tipo => TiposJob.GerarPdf;

    public async Task Executar(JobDb job, CancellationToken ct)
    {
        var arquivo = await arquivos.Obter(job.AlvoId, ct);
        if (arquivo is null || arquivo.Status == "pronto" || arquivo.CursoId is not { } cursoId) return;

        await arquivos.MarcarStatus(arquivo.Id, "processando", ct: ct);
        var bytes = await pdf.Gerar(cursoId, ct);
        using var conteudo = new MemoryStream(bytes);
        await arquivos.SalvarConteudo(arquivo.Id, TiposArquivo.Pdf, "pdf", "application/pdf", conteudo, "questpdf", ct: ct);
    }

    public Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct) =>
        arquivos.MarcarStatus(job.AlvoId, "falhou", erro, ct);
}

/// <summary>Audiolivro do curso completo (alvo = arquivo do tipo audiolivro).</summary>
public sealed class GerarAudiolivroHandler(RepositorioArquivos arquivos, ServicoAudio audio) : IHandlerJob
{
    public string Tipo => TiposJob.GerarAudiolivro;

    public async Task Executar(JobDb job, CancellationToken ct)
    {
        var arquivo = await arquivos.Obter(job.AlvoId, ct);
        if (arquivo is null || arquivo.Status == "pronto" || arquivo.CursoId is not { } cursoId) return;

        await arquivos.MarcarStatus(arquivo.Id, "processando", ct: ct);
        await audio.GerarAudiolivro(arquivo.Id, cursoId, ct);
    }

    public Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct) =>
        arquivos.MarcarStatus(job.AlvoId, "falhou", erro, ct);
}

/// <summary>PDF do certificado (alvo = certificado).</summary>
public sealed class GerarCertificadoHandler(NpgsqlDataSource dataSource, RepositorioArquivos arquivos, GeradorPdfCertificado pdf) : IHandlerJob
{
    public string Tipo => TiposJob.GerarCertificado;

    private sealed class CertificadoDb
    {
        public Guid Id { get; set; }
        public string CodigoVerificacao { get; set; } = "";
        public string NomeAluno { get; set; } = "";
        public string TituloCurso { get; set; } = "";
        public decimal Horas { get; set; }
        public string[] Temas { get; set; } = [];
        public DateTime EmitidoEm { get; set; }
        public Guid? ArquivoId { get; set; }
        public Guid CursoId { get; set; }
    }

    public async Task Executar(JobDb job, CancellationToken ct)
    {
        CertificadoDb certificado;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
        {
            certificado = await conexao.QuerySingleAsync<CertificadoDb>("""
                SELECT ce.id, ce.codigo_verificacao, ce.nome_aluno, ce.titulo_curso, ce.horas, ce.temas, ce.emitido_em,
                       ce.arquivo_id, i.curso_id
                FROM courseai.certificado ce JOIN courseai.inscricao i ON i.id = ce.inscricao_id WHERE ce.id = @AlvoId
                """, new { job.AlvoId });
        }
        if (certificado.ArquivoId is { } existente && (await arquivos.Obter(existente, ct))?.Status == "pronto") return;

        var bytes = pdf.Gerar(new DadosCertificado(certificado.NomeAluno, certificado.TituloCurso, certificado.Horas,
            certificado.Temas, certificado.EmitidoEm, certificado.CodigoVerificacao));

        Guid arquivoId;
        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
            arquivoId = await RepositorioArquivos.CriarPendente(conexao, TiposArquivo.Certificado, certificado.CursoId, null);

        using var conteudo = new MemoryStream(bytes);
        await arquivos.SalvarConteudo(arquivoId, TiposArquivo.Certificado, "pdf", "application/pdf", conteudo, "questpdf", ct: ct);

        await using (var conexao = await dataSource.OpenConnectionAsync(ct))
            await conexao.ExecuteAsync("UPDATE courseai.certificado SET arquivo_id = @ArquivoId WHERE id = @Id",
                new { ArquivoId = arquivoId, certificado.Id });
    }

    public Task AoFalharDefinitivamente(JobDb job, string erro, CancellationToken ct) => Task.CompletedTask;
}

/// <summary>Cria os arquivos pendentes e enfileira as imagens pedidas nos blocos de uma aula.</summary>
public static class ImagensDaAula
{
    /// <summary>Para cada bloco "imagem" sem arquivo, cria o arquivo e grava o id no bloco. Devolve o conteúdo atualizado.</summary>
    public static async Task<string> Preparar(
        NpgsqlConnection conexao, NpgsqlTransaction transacao, Guid cursoId, string conteudoJson)
    {
        var raiz = JsonNode.Parse(conteudoJson)!;
        foreach (var bloco in raiz["blocos"]!.AsArray())
        {
            if (bloco?["tipo"]?.GetValue<string>() != "imagem" || bloco["arquivo_id"] is not null) continue;
            var prompt = bloco["prompt"]?.GetValue<string>() ?? "";
            var arquivoId = await RepositorioArquivos.CriarPendente(conexao, TiposArquivo.ImagemAula, cursoId, prompt, transacao);
            bloco["arquivo_id"] = arquivoId.ToString();
            await FilaJobs.Enfileirar(conexao, TiposJob.GerarImagem, arquivoId, $"{TiposJob.GerarImagem}:{arquivoId}",
                Prioridades.PreCarga, transacao: transacao);
        }
        return raiz.ToJsonString();
    }
}
