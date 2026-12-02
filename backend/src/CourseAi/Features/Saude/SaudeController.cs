using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace CourseAi.Features.Saude;

[ApiController]
[Route("api/saude")]
[AllowAnonymous]
public sealed class SaudeController(NpgsqlDataSource dataSource) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Verificar(CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var generos = await conexao.ExecuteScalarAsync<int>("SELECT count(*) FROM courseai.genero WHERE ativo");
        return Ok(new { status = "ok", generosAtivos = generos });
    }
}
