using CourseAi.Features.Contas;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace CourseAi.Features.Admin;

public sealed record AlterarPlanoRequest(string Plano);

/// <summary>
/// Gestão manual de usuários pelo admin. No MVP a cobrança é manual: o admin ativa o plano assinante aqui.
/// O usuário precisa sair e entrar de novo para o novo plano valer na sessão.
/// </summary>
[ApiController]
[Route("api/admin/usuarios")]
[Authorize(Policy = Politicas.Admin)]
public sealed class AdminUsuariosController(NpgsqlDataSource dataSource) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Listar([FromQuery] string? busca, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var usuarios = await conexao.QueryAsync("""
            SELECT id, email, nome_exibicao AS "nomeExibicao", plano, papel, criado_em AS "criadoEm"
            FROM courseai.usuario
            WHERE @Busca IS NULL OR email ILIKE '%' || @Busca || '%' OR nome_exibicao ILIKE '%' || @Busca || '%'
            ORDER BY criado_em DESC
            LIMIT 100
            """, new { Busca = string.IsNullOrWhiteSpace(busca) ? null : busca.Trim() });
        return Ok(usuarios);
    }

    [HttpPut("{id:guid}/plano")]
    public async Task<IActionResult> AlterarPlano(Guid id, AlterarPlanoRequest request, CancellationToken ct)
    {
        if (request.Plano is not (Planos.Free or Planos.Assinante))
            return ValidationProblem(new ValidationProblemDetails(new Dictionary<string, string[]>
            {
                ["Plano"] = [$"Plano deve ser '{Planos.Free}' ou '{Planos.Assinante}'."],
            }));

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var alterados = await conexao.ExecuteAsync(
            "UPDATE courseai.usuario SET plano = @Plano, atualizado_em = now() WHERE id = @Id",
            new { Id = id, request.Plano });
        return alterados == 0 ? NotFound() : NoContent();
    }
}
