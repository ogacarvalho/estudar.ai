using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace CourseAi.Features.Contas;

public static class ClaimsCourseAi
{
    public const string Plano = "plano";
    public const string Papel = "papel";
}

public static class Politicas
{
    /// <summary>Assinante ou admin: pode gerar cursos.</summary>
    public const string PodeGerar = "PodeGerar";
    public const string Admin = "Admin";
}

/// <summary>Coloca plano e papel no cookie de sessão, para as políticas de autorização.</summary>
public sealed class FabricaClaimsUsuario(UserManager<Usuario> userManager, IOptions<IdentityOptions> options)
    : UserClaimsPrincipalFactory<Usuario>(userManager, options)
{
    protected override async Task<ClaimsIdentity> GenerateClaimsAsync(Usuario usuario)
    {
        var identidade = await base.GenerateClaimsAsync(usuario);
        identidade.AddClaim(new Claim(ClaimsCourseAi.Plano, usuario.Plano));
        identidade.AddClaim(new Claim(ClaimsCourseAi.Papel, usuario.Papel));
        return identidade;
    }
}
