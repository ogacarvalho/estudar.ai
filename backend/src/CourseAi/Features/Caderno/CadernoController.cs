using CourseAi.Features.Contas;
using CourseAi.Features.Cursos;
using Microsoft.AspNetCore.Mvc;

namespace CourseAi.Features.Caderno;

public sealed record NotaRequest(string? Nota);
public sealed record GuardarRequest(bool Guardada);

/// <summary>Caderno do aluno: editar e apagar marcações, guardar respostas do professor e ver o caderno do curso.</summary>
[ApiController]
[Route("api")]
public sealed class CadernoController(RepositorioCaderno caderno, RepositorioCursos cursos) : ControllerBase
{
    [HttpGet("cursos/{id:guid}/caderno")]
    public async Task<IActionResult> DoCurso(Guid id, CancellationToken ct)
    {
        var dados = await cursos.ObterContexto(id, User.IdUsuario(), User.EhAdmin(), ct);
        if (dados is not { } d || !PermissoesCurso.PodeVer(d.Contexto)) return NotFound();
        return Ok(new { aulas = await caderno.DoCurso(User.IdUsuario(), id, ct) });
    }

    [HttpPatch("marcacoes/{id:guid}")]
    public async Task<IActionResult> AtualizarNota(Guid id, NotaRequest pedido, CancellationToken ct)
    {
        if (pedido.Nota?.Length > RepositorioCaderno.MaxNota)
            return BadRequest(new ProblemDetails { Title = $"A nota pode ter até {RepositorioCaderno.MaxNota} caracteres." });
        var marcacao = await caderno.AtualizarNota(User.IdUsuario(), id, pedido.Nota, ct);
        return marcacao is null ? NotFound() : Ok(marcacao);
    }

    [HttpDelete("marcacoes/{id:guid}")]
    public async Task<IActionResult> Apagar(Guid id, CancellationToken ct) =>
        await caderno.Apagar(User.IdUsuario(), id, ct) ? NoContent() : NotFound();

    [HttpPatch("duvidas/{id:guid}")]
    public async Task<IActionResult> Guardar(Guid id, GuardarRequest pedido, CancellationToken ct) =>
        await caderno.GuardarDuvida(User.IdUsuario(), id, pedido.Guardada, ct) ? NoContent() : NotFound();
}
