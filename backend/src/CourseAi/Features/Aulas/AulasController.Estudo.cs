using CourseAi.Features.Caderno;
using CourseAi.Features.Contas;
using CourseAi.Geracao.Professor;
using Microsoft.AspNetCore.Mvc;

namespace CourseAi.Features.Aulas;

public sealed record MarcacaoRequest(int Bloco, string Trecho, int Ocorrencia, string? Nota);
public sealed record DuvidaRequest(string Modo, string? Trecho, string? Pergunta);

/// <summary>Ferramentas de estudo dentro da aula: marca-texto, notas e o professor (PRODUTO.md §6.1 e §6.2).</summary>
public sealed partial class AulasController
{
    private const int MaxPergunta = 600;

    /// <summary>Tudo o que o aluno fez nesta aula: marcações, conversa com o professor e as dúvidas que restam hoje.</summary>
    [HttpGet("{id:guid}/estudo")]
    public async Task<IActionResult> Estudo(Guid id, CancellationToken ct)
    {
        var acesso = await VerificarAcesso(id, ct);
        if (acesso.Erro is not null) return acesso.Erro;
        var usuario = User.IdUsuario();
        return Ok(new
        {
            marcacoes = await caderno.DaAula(usuario, id, ct),
            duvidas = await professor.DaAula(usuario, id, ct),
            limite = await professor.Limite(usuario, User.EhAdmin(), ct),
        });
    }

    [HttpPost("{id:guid}/marcacoes")]
    public async Task<IActionResult> Marcar(Guid id, MarcacaoRequest pedido, CancellationToken ct)
    {
        var trecho = pedido.Trecho?.Trim() ?? "";
        if (trecho.Length == 0 || trecho.Length > RepositorioCaderno.MaxTrecho)
            return Problema(StatusCodes.Status400BadRequest, $"Selecione um trecho de até {RepositorioCaderno.MaxTrecho} caracteres.");
        if (pedido.Nota?.Length > RepositorioCaderno.MaxNota)
            return Problema(StatusCodes.Status400BadRequest, $"A nota pode ter até {RepositorioCaderno.MaxNota} caracteres.");

        var acesso = await VerificarAcesso(id, ct);
        if (acesso.Erro is not null) return acesso.Erro;
        if (acesso.Aula!.Status != "pronta") return Problema(StatusCodes.Status409Conflict, "A aula ainda não está pronta.");

        return Ok(await caderno.Criar(User.IdUsuario(), acesso.Aula.CursoId, id,
            Math.Max(0, pedido.Bloco), trecho, Math.Max(0, pedido.Ocorrencia), pedido.Nota, ct));
    }

    /// <summary>Uma dúvida para o professor. Conta no limite diário; acima dele, 429 com a mensagem para o aluno.</summary>
    [HttpPost("{id:guid}/duvidas")]
    public async Task<IActionResult> Perguntar(Guid id, DuvidaRequest pedido, CancellationToken ct)
    {
        var modo = pedido.Modo ?? "";
        var trecho = string.IsNullOrWhiteSpace(pedido.Trecho) ? null : pedido.Trecho.Trim();
        var pergunta = string.IsNullOrWhiteSpace(pedido.Pergunta) ? null : pedido.Pergunta.Trim();
        if (!ModosDuvida.Todos.Contains(modo)) return Problema(StatusCodes.Status400BadRequest, "Pedido inválido.");
        if (modo == ModosDuvida.Pergunta && pergunta is null) return Problema(StatusCodes.Status400BadRequest, "Escreva sua dúvida.");
        if (modo != ModosDuvida.Pergunta && trecho is null) return Problema(StatusCodes.Status400BadRequest, "Selecione um trecho da aula.");
        if (pergunta?.Length > MaxPergunta) return Problema(StatusCodes.Status400BadRequest, $"A dúvida pode ter até {MaxPergunta} caracteres.");
        if (trecho?.Length > RepositorioCaderno.MaxTrecho) trecho = trecho[..RepositorioCaderno.MaxTrecho];

        var acesso = await VerificarAcesso(id, ct);
        if (acesso.Erro is not null) return acesso.Erro;
        if (acesso.Aula!.Status != "pronta") return Problema(StatusCodes.Status409Conflict, "A aula ainda não está pronta.");

        var usuario = User.IdUsuario();
        var limite = await professor.Limite(usuario, User.EhAdmin(), ct);
        if (limite.Esgotado)
            return Problema(StatusCodes.Status429TooManyRequests,
                $"Você já usou suas {limite.Total} dúvidas de hoje. O professor volta amanhã.");

        try
        {
            var duvida = await professor.Perguntar(usuario, acesso.Aula.CursoId, id, modo, trecho, pergunta, ct);
            return Ok(new { duvida, limite = limite with { Usadas = limite.Usadas + 1 } });
        }
        catch (Exception ex) when (ex is not OperationCanceledException)   // recusa, JSON inválido, API fora do ar
        {
            logger.LogWarning(ex, "Professor não respondeu (aula {Aula})", id);
            return Problema(StatusCodes.Status503ServiceUnavailable, "O professor não conseguiu responder agora. Tente de novo em instantes.");
        }
    }
}
