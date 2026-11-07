using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace CourseAi.Features.Contas;

public sealed record CadastroRequest(string Nome, string Email, string Senha);
public sealed record LoginRequest(string Email, string Senha);
public sealed record AtualizarPerfilRequest(string? NomeExibicao, string? NomeCertificado, string? Tema);

public sealed record PerfilResponse(
    Guid Id, string Email, string NomeExibicao, string? NomeCertificado,
    string Plano, string Papel, string Tema, bool PodeGerar)
{
    public static PerfilResponse De(Usuario u) =>
        new(u.Id, u.Email, u.NomeExibicao, u.NomeCertificado, u.Plano, u.Papel, u.Tema, u.PodeGerar);
}

public sealed class CadastroValidator : AbstractValidator<CadastroRequest>
{
    public CadastroValidator()
    {
        RuleFor(r => r.Nome).NotEmpty().MaximumLength(120);
        RuleFor(r => r.Email).NotEmpty().EmailAddress().MaximumLength(254);
        RuleFor(r => r.Senha).NotEmpty().MinimumLength(8).MaximumLength(128);
    }
}

public sealed class AtualizarPerfilValidator : AbstractValidator<AtualizarPerfilRequest>
{
    public AtualizarPerfilValidator()
    {
        RuleFor(r => r.NomeExibicao).NotEmpty().MaximumLength(120).When(r => r.NomeExibicao is not null);
        RuleFor(r => r.NomeCertificado).NotEmpty().MaximumLength(160).When(r => r.NomeCertificado is not null);
        RuleFor(r => r.Tema).Must(t => t is "escuro" or "claro").When(r => r.Tema is not null)
            .WithMessage("Tema deve ser 'escuro' ou 'claro'.");
    }
}

[ApiController]
[Route("api/contas")]
public sealed class ContasController(UserManager<Usuario> userManager, SignInManager<Usuario> signInManager) : ControllerBase
{
    [HttpPost("cadastro")]
    [AllowAnonymous]
    public async Task<IActionResult> Cadastrar(CadastroRequest request, [FromServices] IValidator<CadastroRequest> validator)
    {
        var validacao = await validator.ValidateAsync(request);
        if (!validacao.IsValid) return ValidationProblem(new ValidationProblemDetails(validacao.ToDictionary()));

        var usuario = new Usuario
        {
            Id = Guid.CreateVersion7(),
            Email = request.Email.Trim(),
            NomeExibicao = request.Nome.Trim(),
        };

        var resultado = await userManager.CreateAsync(usuario, request.Senha);
        if (!resultado.Succeeded) return ErroIdentity(resultado);

        await signInManager.SignInAsync(usuario, isPersistent: true);
        return Ok(PerfilResponse.De(usuario));
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Entrar(LoginRequest request)
    {
        var usuario = await userManager.FindByEmailAsync(request.Email.Trim());
        if (usuario is null) return Unauthorized(new ProblemDetails { Title = "E-mail ou senha inválidos." });

        var resultado = await signInManager.PasswordSignInAsync(usuario, request.Senha, isPersistent: true, lockoutOnFailure: true);
        if (resultado.IsLockedOut)
            return StatusCode(StatusCodes.Status423Locked, new ProblemDetails { Title = "Conta bloqueada temporariamente. Tente novamente em alguns minutos." });
        if (!resultado.Succeeded)
            return Unauthorized(new ProblemDetails { Title = "E-mail ou senha inválidos." });

        return Ok(PerfilResponse.De(usuario));
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Sair()
    {
        await signInManager.SignOutAsync();
        return NoContent();
    }

    [HttpGet("eu")]
    [Authorize]
    public async Task<IActionResult> Eu()
    {
        var usuario = await userManager.GetUserAsync(User);
        return usuario is null ? Unauthorized() : Ok(PerfilResponse.De(usuario));
    }

    [HttpPut("eu")]
    [Authorize]
    public async Task<IActionResult> AtualizarPerfil(
        AtualizarPerfilRequest request, [FromServices] IValidator<AtualizarPerfilRequest> validator)
    {
        var validacao = await validator.ValidateAsync(request);
        if (!validacao.IsValid) return ValidationProblem(new ValidationProblemDetails(validacao.ToDictionary()));

        var usuario = await userManager.GetUserAsync(User);
        if (usuario is null) return Unauthorized();

        if (request.NomeExibicao is not null) usuario.NomeExibicao = request.NomeExibicao.Trim();
        if (request.NomeCertificado is not null) usuario.NomeCertificado = request.NomeCertificado.Trim();
        if (request.Tema is not null) usuario.Tema = request.Tema;

        var resultado = await userManager.UpdateAsync(usuario);
        return resultado.Succeeded ? Ok(PerfilResponse.De(usuario)) : ErroIdentity(resultado);
    }

    private IActionResult ErroIdentity(IdentityResult resultado)
    {
        var erros = resultado.Errors
            .GroupBy(e => e.Code.Contains("Email", StringComparison.OrdinalIgnoreCase) ? "Email"
                        : e.Code.Contains("Password", StringComparison.OrdinalIgnoreCase) ? "Senha" : "Geral")
            .ToDictionary(g => g.Key, g => g.Select(e => e.Description).Distinct().ToArray());
        return ValidationProblem(new ValidationProblemDetails(erros));
    }
}
