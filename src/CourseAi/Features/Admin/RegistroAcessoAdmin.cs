using CourseAi.Features.Cursos;
using Dapper;
using Npgsql;

namespace CourseAi.Features.Admin;

/// <summary>
/// Anota quando um admin vê ou age sobre o curso de outra pessoa (ver docs/PRODUTO.md §2.1).
/// A mesma ação do mesmo admin no mesmo curso é registrada no máximo uma vez a cada 30 minutos,
/// para que as atualizações automáticas das telas não encham a tabela.
/// </summary>
public sealed class RegistroAcessoAdmin(NpgsqlDataSource dataSource, ILogger<RegistroAcessoAdmin> logger)
{
    public static class Acoes
    {
        public const string VerCurso = "ver_curso";
        public const string Inspecionar = "inspecionar";
        public const string Exportar = "exportar";
    }

    /// <summary>Deve registrar? Admin, curso que não é dele nem da plataforma.</summary>
    public static bool Precisa(ContextoCurso c) => c.EhAdmin && !c.EhDono && !c.DaPlataforma;

    public async Task Registrar(Guid usuarioId, Guid cursoId, string acao, CancellationToken ct = default)
    {
        try
        {
            await using var conexao = await dataSource.OpenConnectionAsync(ct);
            await conexao.ExecuteAsync("""
                INSERT INTO courseai.acesso_admin (id, usuario_id, curso_id, acao)
                SELECT @Id, @UsuarioId, @CursoId, @Acao
                WHERE NOT EXISTS (
                    SELECT 1 FROM courseai.acesso_admin
                    WHERE usuario_id = @UsuarioId AND curso_id = @CursoId AND acao = @Acao
                      AND criado_em > now() - interval '30 minutes')
                """, new { Id = Guid.CreateVersion7(), UsuarioId = usuarioId, CursoId = cursoId, Acao = acao });
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Não foi possível registrar o acesso do admin ({Acao})", acao);
        }
    }
}
