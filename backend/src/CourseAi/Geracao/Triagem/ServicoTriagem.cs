using System.Text;
using System.Text.Json;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using Dapper;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Geracao.Triagem;

public sealed record ResultadoTriagemIa(
    bool Permitido, string? MotivoBloqueio, string Genero, string TituloCanonico, List<string> PalavrasChave);

public sealed record CursoSimilar(Guid Id, string Titulo, string Descricao, decimal Score);

public abstract record ResultadoTriagem
{
    public sealed record Bloqueado(string Motivo) : ResultadoTriagem;
    public sealed record Similares(IReadOnlyList<CursoSimilar> Cursos) : ResultadoTriagem;
    public sealed record Aprovado(GeneroDb Genero, string TituloCanonico, IReadOnlyList<string> PalavrasChave) : ResultadoTriagem
    {
        /// <summary>Chamadas de IA da triagem (registro), vinculadas ao curso depois que ele é criado.</summary>
        public IReadOnlyList<Guid> RegistrosIa { get; init; } = [];
    }
}

/// <summary>
/// Etapa 1 (docs/GERACAO.md §3): moderação + gênero + título canônico + palavras-chave,
/// depois busca de cursos parecidos no Postgres e, se houver candidatos, um juiz decide se é "o mesmo curso".
/// </summary>
public sealed class ServicoTriagem(
    IClienteIa ia, RepositorioGeneros generos, ServicoOrcamento orcamento,
    NpgsqlDataSource dataSource, IOptions<OpcoesIa> opcoes)
{
    /// <param name="verificarSimilares">Falso nos experimentos: o tema é gerado mesmo que já exista curso parecido.</param>
    public async Task<ResultadoTriagem> Executar(string pedido, Guid usuarioId, CancellationToken ct, bool verificarSimilares = true)
    {
        var listaGeneros = await generos.ListarAtivos(ct);
        var registros = new List<Guid>();
        var resposta = await ia.GerarJson(new ChamadaIa
        {
            Etapa = Etapas.Triagem,
            Modelo = opcoes.Value.Modelos.Triagem,
            System = [SystemTriagem(listaGeneros)],
            Mensagem = $"Pedido do aluno: {pedido}",
            Schema = SchemaTriagem(listaGeneros.Select(g => g.Slug)),
            MaxTokens = 2000,
            Esforco = opcoes.Value.Esforcos.Triagem,
            Metadados = new Dictionary<string, string> { ["pedido"] = pedido },
        }, ct);
        await orcamento.Registrar(null, Etapas.Triagem, resposta, ct);
        if (resposta.RegistroId is { } r1) registros.Add(r1);

        var triagem = JsonIa.Ler<ResultadoTriagemIa>(resposta.Json);
        if (!triagem.Permitido)
            return new ResultadoTriagem.Bloqueado(triagem.MotivoBloqueio ?? "Este tema não é permitido na plataforma.");

        var genero = listaGeneros.FirstOrDefault(g => g.Slug == triagem.Genero)
                     ?? listaGeneros.First(g => g.Slug == "geral");
        var palavras = triagem.PalavrasChave.Select(p => p.Trim().ToLowerInvariant()).Where(p => p.Length > 0).Distinct().ToList();

        var candidatos = verificarSimilares ? await BuscarCandidatos(triagem.TituloCanonico, palavras, usuarioId, ct) : [];
        if (candidatos.Count > 0)
        {
            var iguais = await JulgarSimilares(pedido, triagem.TituloCanonico, candidatos, registros, ct);
            if (iguais.Count > 0) return new ResultadoTriagem.Similares(iguais);
        }

        return new ResultadoTriagem.Aprovado(genero, triagem.TituloCanonico.Trim(), palavras) { RegistrosIa = registros };
    }

    private async Task<List<CursoSimilar>> BuscarCandidatos(string titulo, List<string> palavras, Guid usuarioId, CancellationToken ct)
    {
        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var candidatos = await conexao.QueryAsync<CursoSimilar>("""
            WITH c AS (
                SELECT id, titulo, descricao,
                       0.4 * similarity(titulo_canonico, @Titulo)
                     + 0.4 * coalesce(
                           cardinality(ARRAY(SELECT unnest(palavras_chave) INTERSECT SELECT unnest(@Palavras::text[])))::numeric
                           / NULLIF(cardinality(ARRAY(SELECT unnest(palavras_chave) UNION SELECT unnest(@Palavras::text[]))), 0), 0)
                     + 0.2 * least(ts_rank(busca, plainto_tsquery('portuguese', courseai.sem_acento(@Titulo))), 1) AS score
                FROM courseai.curso
                WHERE status NOT IN ('arquivado', 'falhou')
                  AND (visibilidade = 'publico' OR dono_id = @UsuarioId)
            )
            SELECT id, titulo, descricao, round(score::numeric, 3) AS score
            FROM c WHERE score >= @Limiar
            ORDER BY score DESC
            LIMIT 10
            """,
            new { Titulo = titulo, Palavras = palavras.ToArray(), UsuarioId = usuarioId, Limiar = opcoes.Value.LimiarSimilaridade });
        return candidatos.ToList();
    }

    private async Task<List<CursoSimilar>> JulgarSimilares(
        string pedido, string titulo, List<CursoSimilar> candidatos, List<Guid> registros, CancellationToken ct)
    {
        var lista = new StringBuilder();
        foreach (var c in candidatos) lista.AppendLine($"- id: {c.Id} | {c.Titulo} — {c.Descricao}");

        var resposta = await ia.GerarJson(new ChamadaIa
        {
            Etapa = Etapas.JuizSimilaridade,
            Modelo = opcoes.Value.Modelos.Triagem,
            System = ["""
                Você decide se um pedido de curso já é atendido por cursos existentes.
                Considere "o mesmo curso" apenas quando o curso existente cobre essencialmente o mesmo tema, para o
                mesmo público e contexto. Recortes diferentes (outro setor, outro nível, outro país, outra ferramenta)
                NÃO são o mesmo curso. Devolva os ids dos cursos que são o mesmo curso (lista vazia se nenhum).
                """],
            Mensagem = $"Pedido: {pedido}\nTítulo de referência: {titulo}\n\nCursos existentes:\n{lista}",
            Schema = JsonIa.Schema("""
                {
                  "type": "object", "additionalProperties": false, "required": ["ids_iguais"],
                  "properties": { "ids_iguais": { "type": "array", "items": { "type": "string" } } }
                }
                """),
            MaxTokens = 1000,
            Esforco = opcoes.Value.Esforcos.Triagem,
        }, ct);
        await orcamento.Registrar(null, Etapas.JuizSimilaridade, resposta, ct);
        if (resposta.RegistroId is { } r2) registros.Add(r2);

        var ids = resposta.Json.GetProperty("ids_iguais").EnumerateArray()
            .Select(e => Guid.TryParse(e.GetString(), out var id) ? id : Guid.Empty)
            .ToHashSet();
        return candidatos.Where(c => ids.Contains(c.Id)).ToList();
    }

    private static string SystemTriagem(IEnumerable<GeneroDb> generos)
    {
        var lista = new StringBuilder();
        foreach (var g in generos) lista.AppendLine($"- {g.Slug}: {g.Descricao.ReplaceLineEndings(" ")}");

        return $"""
            Você faz a triagem de pedidos de cursos numa plataforma de cursos online gerados por IA.

            1. "permitido": false apenas se o pedido for claramente malicioso ou ilegal (ex.: armas, drogas ilícitas,
               invasão de sistemas, fraude, ódio, conteúdo sexual, automutilação) ou não for um tema de curso.
               Temas sensíveis tratados de forma educativa e segura (saúde, direito, segurança defensiva) são permitidos.
               Se bloquear, "motivo_bloqueio" explica em uma frase curta e respeitosa, em português.
            2. "genero": o slug do gênero mais adequado. Use "geral" só se nenhum outro servir.
            3. "titulo_canonico": título curto e neutro do curso, em português, que descreva o tema e o recorte.
            4. "palavras_chave": 5 a 8 termos curtos, em minúsculas, que identifiquem o tema.

            Gêneros disponíveis:
            {lista}
            """;
    }

    private static JsonElement SchemaTriagem(IEnumerable<string> slugs) => JsonIa.Schema($$"""
        {
          "type": "object",
          "additionalProperties": false,
          "required": ["permitido", "motivo_bloqueio", "genero", "titulo_canonico", "palavras_chave"],
          "properties": {
            "permitido": { "type": "boolean" },
            "motivo_bloqueio": { "type": ["string", "null"] },
            "genero": { "type": "string", "enum": [{{string.Join(", ", slugs.Select(s => $"\"{s}\""))}}] },
            "titulo_canonico": { "type": "string" },
            "palavras_chave": { "type": "array", "items": { "type": "string" } }
          }
        }
        """);
}
