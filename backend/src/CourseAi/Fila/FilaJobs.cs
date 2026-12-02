using System.Data;
using Dapper;

namespace CourseAi.Fila;

public static class TiposJob
{
    public const string GerarRoteiro = "gerar_roteiro";
    public const string GerarAula = "gerar_aula";
    public const string CompletarCurso = "completar_curso";
    public const string GerarImagem = "gerar_imagem";
    public const string GerarAudioAula = "gerar_audio_aula";
    public const string GerarPdf = "gerar_pdf";
    public const string GerarAudiolivro = "gerar_audiolivro";
    public const string GerarCertificado = "gerar_certificado";
}

public static class Prioridades
{
    /// <summary>O usuário está esperando na tela (roteiro novo, aula aberta).</summary>
    public const int Usuario = 100;
    /// <summary>Próxima aula, gerada antes de o usuário pedir.</summary>
    public const int PreCarga = 50;
    /// <summary>Completar curso inteiro (publicação, admin).</summary>
    public const int Lote = 10;
}

/// <summary>Enfileira jobs na tabela <c>job</c>. Idempotente pela chave.</summary>
public static class FilaJobs
{
    /// <summary>
    /// Cria o job, ou reativa um job já existente com a mesma chave se ele tiver falhado.
    /// Se já estiver pendente, só eleva a prioridade quando a nova for maior.
    /// </summary>
    /// <param name="reativarConcluido">
    /// Também reativa um job já concluído. Use quando o resultado sabidamente não existe (ex.: a aula foi aberta
    /// e não está pronta): sem isso, um job "concluído" com resultado ausente travaria o alvo para sempre.
    /// O handler é idempotente, então rodar de novo um alvo já pronto não faz nada.
    /// </param>
    public static Task Enfileirar(
        IDbConnection conexao, string tipo, Guid alvoId, string chave, int prioridade, int maxTentativas = 3,
        IDbTransaction? transacao = null, bool reativarConcluido = false) =>
        conexao.ExecuteAsync("""
            INSERT INTO courseai.job (id, tipo, alvo_id, chave_idempotencia, prioridade, max_tentativas)
            VALUES (@Id, @Tipo, @AlvoId, @Chave, @Prioridade, @MaxTentativas)
            ON CONFLICT (chave_idempotencia) DO UPDATE SET
                status = CASE WHEN courseai.job.status = ANY(@Reativar) THEN 'pendente' ELSE courseai.job.status END,
                tentativas = CASE WHEN courseai.job.status = ANY(@Reativar) THEN 0 ELSE courseai.job.tentativas END,
                erro = CASE WHEN courseai.job.status = ANY(@Reativar) THEN NULL ELSE courseai.job.erro END,
                disponivel_em = CASE WHEN courseai.job.status = ANY(@Reativar) THEN now() ELSE courseai.job.disponivel_em END,
                finalizado_em = CASE WHEN courseai.job.status = ANY(@Reativar) THEN NULL ELSE courseai.job.finalizado_em END,
                prioridade = greatest(courseai.job.prioridade, excluded.prioridade)
            """,
            new
            {
                Id = Guid.CreateVersion7(), Tipo = tipo, AlvoId = alvoId, Chave = chave, Prioridade = prioridade, MaxTentativas = maxTentativas,
                Reativar = reativarConcluido ? new[] { "falhou", "cancelado", "concluido" } : new[] { "falhou", "cancelado" },
            },
            transacao);

    public static string ChaveRoteiro(Guid cursoId, int versao) => $"{TiposJob.GerarRoteiro}:{cursoId}:{versao}";
    public static string ChaveAula(Guid aulaId, int versao) => $"{TiposJob.GerarAula}:{aulaId}:{versao}";
    public static string ChaveCompletar(Guid cursoId, int versaoRoteiro) => $"{TiposJob.CompletarCurso}:{cursoId}:{versaoRoteiro}";
    public static string ChaveAudioAula(Guid aulaId, int versao) => $"{TiposJob.GerarAudioAula}:{aulaId}:{versao}";
    public static string ChaveArquivo(string tipo, Guid arquivoId) => $"{tipo}:{arquivoId}";
}
