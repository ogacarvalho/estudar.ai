using Dapper;
using Microsoft.AspNetCore.Identity;
using Npgsql;

namespace CourseAi.Features.Contas;

/// <summary>
/// Store do ASP.NET Core Identity sobre a tabela <c>courseai.usuario</c>, com Dapper.
/// O "nome de usuário" do Identity é o próprio e-mail.
/// </summary>
public sealed class UsuarioStore(NpgsqlDataSource dataSource) :
    IUserPasswordStore<Usuario>,
    IUserEmailStore<Usuario>,
    IUserSecurityStampStore<Usuario>,
    IUserLockoutStore<Usuario>
{
    private const string Colunas = """
        id, email, email_normalizado, senha_hash, carimbo_seguranca, nome_exibicao, nome_certificado,
        plano, papel, tema, tentativas_falhas, bloqueado_ate
        """;

    // ── Persistência ────────────────────────────────────────────────

    public async Task<IdentityResult> CreateAsync(Usuario usuario, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("""
            INSERT INTO courseai.usuario
                (id, email, email_normalizado, senha_hash, carimbo_seguranca, nome_exibicao,
                 nome_certificado, plano, papel, tema, tentativas_falhas, bloqueado_ate)
            VALUES
                (@Id, @Email, @EmailNormalizado, @SenhaHash, @CarimboSeguranca, @NomeExibicao,
                 @NomeCertificado, @Plano, @Papel, @Tema, @TentativasFalhas, @BloqueadoAte)
            """, usuario);
        return IdentityResult.Success;
    }

    public async Task<IdentityResult> UpdateAsync(Usuario usuario, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("""
            UPDATE courseai.usuario SET
                email = @Email, email_normalizado = @EmailNormalizado, senha_hash = @SenhaHash,
                carimbo_seguranca = @CarimboSeguranca, nome_exibicao = @NomeExibicao,
                nome_certificado = @NomeCertificado, plano = @Plano, papel = @Papel, tema = @Tema,
                tentativas_falhas = @TentativasFalhas, bloqueado_ate = @BloqueadoAte, atualizado_em = now()
            WHERE id = @Id
            """, usuario);
        return IdentityResult.Success;
    }

    public async Task<IdentityResult> DeleteAsync(Usuario usuario, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await conexao.ExecuteAsync("DELETE FROM courseai.usuario WHERE id = @Id", new { usuario.Id });
        return IdentityResult.Success;
    }

    public async Task<Usuario?> FindByIdAsync(string userId, CancellationToken ct)
    {
        if (!Guid.TryParse(userId, out var id)) return null;
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleOrDefaultAsync<Usuario>(
            $"SELECT {Colunas} FROM courseai.usuario WHERE id = @id", new { id });
    }

    public async Task<Usuario?> FindByEmailAsync(string normalizedEmail, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        return await conexao.QuerySingleOrDefaultAsync<Usuario>(
            $"SELECT {Colunas} FROM courseai.usuario WHERE email_normalizado = @normalizedEmail", new { normalizedEmail });
    }

    public Task<Usuario?> FindByNameAsync(string normalizedUserName, CancellationToken ct) =>
        FindByEmailAsync(normalizedUserName, ct);

    // ── Identificação (nome de usuário = e-mail) ───────────────────

    public Task<string> GetUserIdAsync(Usuario usuario, CancellationToken ct) => Task.FromResult(usuario.Id.ToString());
    public Task<string?> GetUserNameAsync(Usuario usuario, CancellationToken ct) => Task.FromResult<string?>(usuario.Email);
    public Task SetUserNameAsync(Usuario usuario, string? userName, CancellationToken ct) => Task.CompletedTask;
    public Task<string?> GetNormalizedUserNameAsync(Usuario usuario, CancellationToken ct) => Task.FromResult<string?>(usuario.EmailNormalizado);
    public Task SetNormalizedUserNameAsync(Usuario usuario, string? normalizedName, CancellationToken ct) => Task.CompletedTask;

    // ── E-mail ──────────────────────────────────────────────────────

    public Task<string?> GetEmailAsync(Usuario usuario, CancellationToken ct) => Task.FromResult<string?>(usuario.Email);

    public Task SetEmailAsync(Usuario usuario, string? email, CancellationToken ct)
    {
        usuario.Email = email ?? "";
        return Task.CompletedTask;
    }

    public Task<string?> GetNormalizedEmailAsync(Usuario usuario, CancellationToken ct) => Task.FromResult<string?>(usuario.EmailNormalizado);

    public Task SetNormalizedEmailAsync(Usuario usuario, string? normalizedEmail, CancellationToken ct)
    {
        usuario.EmailNormalizado = normalizedEmail ?? "";
        return Task.CompletedTask;
    }

    // Confirmação de e-mail fica para depois do MVP.
    public Task<bool> GetEmailConfirmedAsync(Usuario usuario, CancellationToken ct) => Task.FromResult(true);
    public Task SetEmailConfirmedAsync(Usuario usuario, bool confirmed, CancellationToken ct) => Task.CompletedTask;

    // ── Senha ───────────────────────────────────────────────────────

    public Task SetPasswordHashAsync(Usuario usuario, string? passwordHash, CancellationToken ct)
    {
        usuario.SenhaHash = passwordHash ?? "";
        return Task.CompletedTask;
    }

    public Task<string?> GetPasswordHashAsync(Usuario usuario, CancellationToken ct) => Task.FromResult<string?>(usuario.SenhaHash);
    public Task<bool> HasPasswordAsync(Usuario usuario, CancellationToken ct) => Task.FromResult(usuario.SenhaHash.Length > 0);

    // ── Carimbo de segurança ────────────────────────────────────────

    public Task SetSecurityStampAsync(Usuario usuario, string stamp, CancellationToken ct)
    {
        usuario.CarimboSeguranca = stamp;
        return Task.CompletedTask;
    }

    public Task<string?> GetSecurityStampAsync(Usuario usuario, CancellationToken ct) => Task.FromResult<string?>(usuario.CarimboSeguranca);

    // ── Bloqueio por tentativas ─────────────────────────────────────

    public Task<DateTimeOffset?> GetLockoutEndDateAsync(Usuario usuario, CancellationToken ct) => Task.FromResult(usuario.BloqueadoAte);

    public Task SetLockoutEndDateAsync(Usuario usuario, DateTimeOffset? lockoutEnd, CancellationToken ct)
    {
        usuario.BloqueadoAte = lockoutEnd;
        return Task.CompletedTask;
    }

    public Task<int> IncrementAccessFailedCountAsync(Usuario usuario, CancellationToken ct) => Task.FromResult(++usuario.TentativasFalhas);

    public Task ResetAccessFailedCountAsync(Usuario usuario, CancellationToken ct)
    {
        usuario.TentativasFalhas = 0;
        return Task.CompletedTask;
    }

    public Task<int> GetAccessFailedCountAsync(Usuario usuario, CancellationToken ct) => Task.FromResult(usuario.TentativasFalhas);
    public Task<bool> GetLockoutEnabledAsync(Usuario usuario, CancellationToken ct) => Task.FromResult(true);
    public Task SetLockoutEnabledAsync(Usuario usuario, bool enabled, CancellationToken ct) => Task.CompletedTask;

    public void Dispose() { }
}
