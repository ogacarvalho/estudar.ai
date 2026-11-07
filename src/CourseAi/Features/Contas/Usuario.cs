namespace CourseAi.Features.Contas;

public static class Planos
{
    public const string Free = "free";
    public const string Assinante = "assinante";
}

public static class Papeis
{
    public const string Usuario = "usuario";
    public const string Admin = "admin";
}

/// <summary>Usuário da plataforma. Mapeia a tabela <c>courseai.usuario</c>.</summary>
public sealed class Usuario
{
    public Guid Id { get; set; }
    public string Email { get; set; } = "";
    public string EmailNormalizado { get; set; } = "";
    public string SenhaHash { get; set; } = "";
    public string CarimboSeguranca { get; set; } = "";
    public string NomeExibicao { get; set; } = "";
    public string? NomeCertificado { get; set; }
    public string Plano { get; set; } = Planos.Free;
    public string Papel { get; set; } = Papeis.Usuario;
    public string Tema { get; set; } = "escuro";
    public int TentativasFalhas { get; set; }
    public DateTimeOffset? BloqueadoAte { get; set; }

    public bool EhAdmin => Papel == Papeis.Admin;

    /// <summary>Pode gerar cursos: assinante ou admin.</summary>
    public bool PodeGerar => Plano == Planos.Assinante || EhAdmin;
}
