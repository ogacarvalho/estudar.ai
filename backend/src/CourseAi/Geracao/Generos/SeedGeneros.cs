using Dapper;
using Npgsql;

namespace CourseAi.Geracao.Generos;

/// <summary>
/// Sincroniza a tabela <c>genero</c> com os arquivos de <c>generos/</c>.
/// Gênero novo é inserido; gênero alterado tem os campos atualizados e a versão incrementada;
/// gênero cujo arquivo foi removido fica inativo (não é apagado, pois cursos o referenciam).
/// </summary>
public sealed class SeedGeneros(NpgsqlDataSource dataSource, ILogger<SeedGeneros> logger)
{
    public async Task Executar(string pastaGeneros, CancellationToken ct = default)
    {
        var templates = LeitorGeneros.LerPasta(pastaGeneros);

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        await using var transacao = await conexao.BeginTransactionAsync(ct);

        var alterados = 0;
        foreach (var t in templates)
        {
            alterados += await conexao.ExecuteAsync("""
                INSERT INTO courseai.genero
                    (id, slug, nome, descricao, blocos_permitidos, estilo_imagem,
                     orientacoes_roteiro, orientacoes_redator, evitar, hash_conteudo, arquivo_pratica)
                VALUES
                    (@Id, @Slug, @Nome, @Descricao, @BlocosPermitidos, @EstiloImagem,
                     @OrientacoesRoteiro, @OrientacoesRedator, @Evitar, @HashConteudo, @ArquivoPratica)
                ON CONFLICT (slug) DO UPDATE SET
                    nome = excluded.nome,
                    descricao = excluded.descricao,
                    blocos_permitidos = excluded.blocos_permitidos,
                    estilo_imagem = excluded.estilo_imagem,
                    orientacoes_roteiro = excluded.orientacoes_roteiro,
                    orientacoes_redator = excluded.orientacoes_redator,
                    evitar = excluded.evitar,
                    hash_conteudo = excluded.hash_conteudo,
                    arquivo_pratica = excluded.arquivo_pratica,
                    versao = courseai.genero.versao + 1,
                    ativo = true,
                    atualizado_em = now()
                WHERE courseai.genero.hash_conteudo <> excluded.hash_conteudo
                   OR NOT courseai.genero.ativo
                """,
                new
                {
                    Id = Guid.CreateVersion7(),
                    t.Slug, t.Nome, t.Descricao,
                    BlocosPermitidos = t.BlocosPermitidos.ToArray(),
                    t.EstiloImagem, t.OrientacoesRoteiro, t.OrientacoesRedator, t.Evitar, t.HashConteudo, t.ArquivoPratica,
                },
                transacao);
        }

        var desativados = await conexao.ExecuteAsync("""
            UPDATE courseai.genero SET ativo = false, atualizado_em = now()
            WHERE ativo AND NOT (slug = ANY(@Slugs))
            """,
            new { Slugs = templates.Select(t => t.Slug).ToArray() },
            transacao);

        await transacao.CommitAsync(ct);
        logger.LogInformation(
            "Gêneros sincronizados: {Total} arquivos, {Alterados} inseridos/atualizados, {Desativados} desativados",
            templates.Count, alterados, desativados);
    }
}
