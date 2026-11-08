using CourseAi.Features.Admin;
using CourseAi.Features.Contas;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Triagem;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Npgsql;

namespace CourseAi.Features.Cursos;

public sealed record CriarCursoRequest(string Pedido);

[ApiController]
[Route("api/cursos")]
public sealed class CursosController(
    RepositorioCursos cursos, ServicoTriagem triagem, IOptions<OpcoesIa> opcoes, NpgsqlDataSource dataSource,
    RegistroAcessoAdmin acessosAdmin, ILogger<CursosController> logger) : ControllerBase
{
    /// <summary>
    /// Triagem → (bloqueado | cursos parecidos | curso criado). O roteiro é gerado em segundo plano;
    /// o frontend acompanha pelo status do curso.
    /// </summary>
    [HttpPost]
    [Authorize(Policy = Politicas.PodeGerar)]
    public async Task<IActionResult> Criar(CriarCursoRequest request, CancellationToken ct)
    {
        var pedido = request.Pedido?.Trim() ?? "";
        if (pedido.Length is < 5 or > 300)
            return Problema(StatusCodes.Status400BadRequest, "Descreva o tema do curso em 5 a 300 caracteres.");

        var usuarioId = User.IdUsuario();
        var ehAdmin = User.EhAdmin();
        if (!ehAdmin && await cursos.CursosCriadosNoMes(usuarioId, ct) >= opcoes.Value.CursosPorMes)
            return Problema(StatusCodes.Status429TooManyRequests,
                $"Você já gerou {opcoes.Value.CursosPorMes} cursos este mês. O limite renova no dia 1º.");

        ResultadoTriagem resultado;
        try
        {
            resultado = await triagem.Executar(pedido, usuarioId, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Falha na triagem do pedido");
            return Problema(StatusCodes.Status503ServiceUnavailable, "Não foi possível analisar seu pedido agora. Tente novamente em instantes.");
        }

        switch (resultado)
        {
            case ResultadoTriagem.Bloqueado b:
                return Problema(StatusCodes.Status422UnprocessableEntity, b.Motivo);

            case ResultadoTriagem.Similares s:
                return Ok(new { resultado = "similares", cursos = s.Cursos.Select(c => new { c.Id, c.Titulo, c.Descricao }) });

            case ResultadoTriagem.Aprovado a:
                var cursoId = await cursos.Criar(usuarioId, ehAdmin, pedido, a.Genero, a.TituloCanonico, a.PalavrasChave,
                    opcoes.Value.OrcamentoPorCurso, ct);
                await ClienteIaRegistrado.VincularCurso(dataSource, a.RegistrosIa, cursoId, ct);
                return CreatedAtAction(nameof(Obter), new { id = cursoId }, new { resultado = "criado", cursoId });

            default:
                throw new InvalidOperationException("Resultado de triagem desconhecido.");
        }
    }

    /// <summary>Quantos cursos o usuário ainda pode gerar no mês (admin: sem limite).</summary>
    [HttpGet("limite")]
    [Authorize(Policy = Politicas.PodeGerar)]
    public async Task<IActionResult> Limite(CancellationToken ct)
    {
        if (User.EhAdmin()) return Ok(new { ilimitado = true, usados = 0, limite = 0, restantes = 0 });
        var usados = await cursos.CursosCriadosNoMes(User.IdUsuario(), ct);
        var limite = opcoes.Value.CursosPorMes;
        return Ok(new { ilimitado = false, usados, limite, restantes = Math.Max(0, limite - usados) });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Obter(Guid id, CancellationToken ct)
    {
        var dados = await cursos.ObterContexto(id, User.IdUsuario(), User.EhAdmin(), ct);
        if (dados is not { } d || !PermissoesCurso.PodeVer(d.Contexto)) return NotFound();
        if (d.Contexto.SomenteLeitura) await acessosAdmin.Registrar(User.IdUsuario(), id, RegistroAcessoAdmin.Acoes.VerCurso, ct);
        return Ok(await cursos.ObterDetalhe(id, d.Contexto, d.InscricaoId, ct));
    }

    [HttpPost("{id:guid}/inscricao")]
    public Task<IActionResult> Inscrever(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.Inscrever, (_, usuarioId) => cursos.Inscrever(id, usuarioId, ct), ct);

    [HttpDelete("{id:guid}/inscricao")]
    public Task<IActionResult> Desinscrever(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.Desinscrever, (_, usuarioId) => cursos.Desinscrever(id, usuarioId, ct), ct);

    [HttpPost("{id:guid}/publicar")]
    public Task<IActionResult> Publicar(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.Publicar, (versao, _) => cursos.Publicar(id, versao, ct), ct);

    [HttpPost("{id:guid}/despublicar")]
    public Task<IActionResult> Despublicar(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.Despublicar, (_, _) => cursos.Despublicar(id, ct), ct);

    [HttpPost("{id:guid}/completar")]
    public Task<IActionResult> Completar(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.Completar, (versao, _) => cursos.Completar(id, versao, ct), ct);

    [HttpDelete("{id:guid}")]
    public Task<IActionResult> Arquivar(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.Arquivar, (_, _) => cursos.Arquivar(id, ct), ct);

    [HttpPost("{id:guid}/regerar-roteiro")]
    public Task<IActionResult> RegerarRoteiro(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.RegerarRoteiro, (_, _) => cursos.RegerarRoteiro(id, opcoes.Value.OrcamentoPorCurso, ct), ct);

    [HttpPost("{id:guid}/regerar-conteudo")]
    public Task<IActionResult> RegerarConteudo(Guid id, CancellationToken ct) =>
        Executar(id, Acoes.RegerarConteudo, (_, _) => cursos.RegerarConteudo(id, opcoes.Value.OrcamentoPorCurso, ct), ct);

    /// <summary>Estado do PDF e do audiolivro (dono ou admin, curso completo).</summary>
    /// <summary>
    /// Kit do curso (PRODUTO.md §6.4): os blocos "modelo" das aulas já escritas, na ordem do curso, para baixar
    /// num lugar só. Quem tem acesso só de leitura (admin em curso de outra pessoa) não abre aulas e não recebe o kit.
    /// </summary>
    [HttpGet("{id:guid}/kit")]
    public async Task<IActionResult> Kit(Guid id, CancellationToken ct)
    {
        var dados = await cursos.ObterContexto(id, User.IdUsuario(), User.EhAdmin(), ct);
        if (dados is not { } d || !PermissoesCurso.PodeVer(d.Contexto) || d.Contexto.SomenteLeitura) return NotFound();

        await using var conexao = await dataSource.OpenConnectionAsync(ct);
        var itens = await conexao.QueryAsync<(Guid AulaId, string AulaTitulo, string Bloco)>("""
            SELECT a.id, a.titulo, b.bloco::text
            FROM courseai.aula a
            JOIN courseai.modulo m ON m.id = a.modulo_id
            CROSS JOIN LATERAL jsonb_array_elements(a.conteudo_json -> 'blocos') AS b(bloco)
            WHERE m.curso_id = @id AND a.status = 'pronta' AND b.bloco ->> 'tipo' = 'modelo'
            ORDER BY m.ordem, a.ordem
            """, new { id });
        return Ok(itens.Select(i => new { i.AulaId, i.AulaTitulo, modelo = System.Text.Json.JsonDocument.Parse(i.Bloco).RootElement.Clone() }));
    }

    [HttpGet("{id:guid}/derivados")]
    public async Task<IActionResult> Derivados(Guid id, CancellationToken ct)
    {
        var dados = await cursos.ObterContexto(id, User.IdUsuario(), User.EhAdmin(), ct);
        if (dados is not { } d || !PermissoesCurso.PodeVer(d.Contexto)) return NotFound();
        if (!PermissoesCurso.Calcular(d.Contexto).Contains(Acoes.BaixarPdf))
            return Problema(StatusCodes.Status403Forbidden, "PDF e áudio ficam disponíveis para o dono quando o curso estiver completo.");
        return Ok(await cursos.ObterDerivados(id, ct));
    }

    /// <summary>Pede a geração do PDF ou do audiolivro (em fila).</summary>
    [HttpPost("{id:guid}/derivados/{tipo}")]
    public Task<IActionResult> SolicitarDerivado(Guid id, string tipo, CancellationToken ct) =>
        tipo is "pdf" or "audiolivro"
            ? Executar(id, tipo == "pdf" ? Acoes.BaixarPdf : Acoes.BaixarAudiolivro, (_, _) => cursos.SolicitarDerivado(id, tipo, ct), ct)
            : Task.FromResult<IActionResult>(NotFound());

    /// <summary>Executa uma ação só se ela estiver na lista de ações permitidas para (usuário, curso).</summary>
    private async Task<IActionResult> Executar(Guid id, string acao, Func<int, Guid, Task> operacao, CancellationToken ct)
    {
        var usuarioId = User.IdUsuario();
        var dados = await cursos.ObterContexto(id, usuarioId, User.EhAdmin(), ct);
        if (dados is not { } d || !PermissoesCurso.PodeVer(d.Contexto)) return NotFound();
        if (!PermissoesCurso.Calcular(d.Contexto).Contains(acao))
            return Problema(StatusCodes.Status403Forbidden, "Esta ação não está disponível para este curso.");

        await operacao(d.VersaoRoteiro, usuarioId);
        // Ação de admin no curso de outra pessoa (ex.: arquivar por moderação): fica registrada.
        if (RegistroAcessoAdmin.Precisa(d.Contexto)) await acessosAdmin.Registrar(usuarioId, id, acao, ct);
        return NoContent();
    }

    private ObjectResult Problema(int status, string titulo) =>
        StatusCode(status, new ProblemDetails { Status = status, Title = titulo });
}
