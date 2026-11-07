using CourseAi.Features.Contas;
using CourseAi.Features.Cursos;
using Microsoft.AspNetCore.Mvc;

namespace CourseAi.Features.Biblioteca;

[ApiController]
[Route("api/biblioteca")]
public sealed class BibliotecaController(RepositorioCursos cursos) : ControllerBase
{
    /// <summary>Cursos em que o usuário está inscrito (inclui os que ele gerou).</summary>
    [HttpGet("meus")]
    public async Task<IActionResult> Meus(CancellationToken ct) =>
        Ok(await cursos.ListarInscritos(User.IdUsuario(), User.EhAdmin(), ct));

    /// <summary>Cursos públicos e completos.</summary>
    [HttpGet("comunidade")]
    public async Task<IActionResult> Comunidade([FromQuery] string? busca, CancellationToken ct) =>
        Ok(await cursos.ListarComunidade(User.IdUsuario(), User.EhAdmin(), busca, ct));
}
