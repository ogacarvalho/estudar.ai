using Microsoft.AspNetCore.Identity;

namespace CourseAi.Features.Contas;

/// <summary>Mensagens de erro do Identity em português (só as que o cadastro e o login usam).</summary>
public sealed class DescritorErrosIdentity : IdentityErrorDescriber
{
    private const string EmailEmUso = "Este e-mail já está cadastrado.";

    public override IdentityError DuplicateEmail(string email) => new() { Code = nameof(DuplicateEmail), Description = EmailEmUso };
    public override IdentityError DuplicateUserName(string userName) => new() { Code = nameof(DuplicateEmail), Description = EmailEmUso };
    public override IdentityError InvalidEmail(string? email) => new() { Code = nameof(InvalidEmail), Description = "E-mail inválido." };
    public override IdentityError InvalidUserName(string? userName) => new() { Code = nameof(InvalidEmail), Description = "E-mail inválido." };
    public override IdentityError PasswordTooShort(int length) =>
        new() { Code = nameof(PasswordTooShort), Description = $"A senha precisa ter pelo menos {length} caracteres." };
}
