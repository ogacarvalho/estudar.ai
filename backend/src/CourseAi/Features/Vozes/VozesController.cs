using CourseAi.Geracao.Audio;
using CourseAi.Infra.Tts;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace CourseAi.Features.Vozes;

/// <summary>
/// Vozes da narração que o dono pode escolher para o curso, com uma amostra de cada uma (a mesma frase para todas,
/// para comparar o tom). A amostra é gerada pelo Kokoro na primeira vez e fica guardada.
/// </summary>
[ApiController]
[Route("api/vozes")]
public sealed class VozesController(ServicoAudio audio, IOptions<OpcoesTts> opcoes, ILogger<VozesController> logger) : ControllerBase
{
    [HttpGet]
    public IActionResult Listar() => Ok(opcoes.Value.VozesDisponiveis.Select(v => new
    {
        v.Id, v.Nome, v.Descricao,
        Padrao = v.Id == opcoes.Value.Voz,
        AmostraUrl = $"/api/vozes/{Uri.EscapeDataString(v.Id)}/amostra",
    }));

    [HttpGet("{id}/amostra")]
    public async Task<IActionResult> Amostra(string id, CancellationToken ct)
    {
        if (!opcoes.Value.VozExiste(id)) return NotFound();
        try
        {
            var caminho = await audio.AudioDaLeitura(opcoes.Value.FraseAmostra, id, ct);
            Response.Headers.CacheControl = "private, no-cache";
            return PhysicalFile(caminho, "audio/ogg", enableRangeProcessing: true);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Não foi possível gerar a amostra da voz {Voz}", id);
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new ProblemDetails { Status = 503, Title = "A amostra não está disponível agora." });
        }
    }
}
