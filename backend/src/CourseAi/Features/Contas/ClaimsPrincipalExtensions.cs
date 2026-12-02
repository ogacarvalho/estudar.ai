using System.Security.Claims;

namespace CourseAi.Features.Contas;

public static class ClaimsPrincipalExtensions
{
    public static Guid IdUsuario(this ClaimsPrincipal usuario) =>
        Guid.Parse(usuario.FindFirstValue(ClaimTypes.NameIdentifier)
                   ?? throw new InvalidOperationException("Usuário sem identificador na sessão."));

    public static bool EhAdmin(this ClaimsPrincipal usuario) => usuario.HasClaim(ClaimsCourseAi.Papel, Papeis.Admin);
}
