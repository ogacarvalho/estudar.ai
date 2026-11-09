namespace CourseAi.Features.Cursos;

public static class StatusCurso
{
    public const string GerandoRoteiro = "gerando_roteiro";
    public const string Pronto = "pronto";
    public const string Completando = "completando";
    public const string Completo = "completo";
    public const string Falhou = "falhou";
    public const string Arquivado = "arquivado";

    /// <summary>Curso com estrutura pronta para ser estudado.</summary>
    public static bool Estudavel(string status) => status is Pronto or Completando or Completo;
}

public static class Acoes
{
    public const string Inscrever = "inscrever";
    public const string Desinscrever = "desinscrever";
    public const string Publicar = "publicar";
    public const string Despublicar = "despublicar";
    public const string Arquivar = "arquivar";
    public const string Completar = "completar";
    public const string RegerarRoteiro = "regerar_roteiro";
    public const string RegerarConteudo = "regerar_conteudo";
    public const string BaixarPdf = "baixar_pdf";
    public const string BaixarAudiolivro = "baixar_audiolivro";
    public const string Inspecionar = "inspecionar";
    public const string EscolherVoz = "escolher_voz";
}

/// <summary>Tudo o que é preciso saber sobre (usuário, curso) para decidir permissões.</summary>
public sealed record ContextoCurso(
    bool EhDono, bool EhAdmin, bool Inscrito, bool TemOutrosInscritos, string Status, string Visibilidade,
    bool DaPlataforma = false, bool VozLivre = false)
{
    // VozLivre: nenhuma aula tem áudio e ninguém concluiu aula ainda. Só o contexto da página do curso calcula
    // (as listas não oferecem a escolha de voz).

    public bool Publico => Visibilidade == "publico";

    /// <summary>
    /// Admin olhando o curso de outra pessoa que não está aberto à comunidade (privado, ou publicado mas ainda
    /// incompleto). Ele vê e inspeciona, mas não abre aulas, não gera conteúdo nem se inscreve; o acesso é registrado.
    /// </summary>
    public bool SomenteLeitura =>
        EhAdmin && !EhDono && !Inscrito && !DaPlataforma && !(Publico && Status == StatusCurso.Completo);

    /// <summary>Quem administra o curso: o dono ou, em cursos da plataforma, qualquer admin.</summary>
    public bool Gestor => EhDono || (EhAdmin && DaPlataforma);
}

/// <summary>Regra única de permissões por curso (docs/ARQUITETURA.md §3.5). O frontend recebe a lista pronta.</summary>
public static class PermissoesCurso
{
    public static bool PodeVer(ContextoCurso c) =>
        c.Status != StatusCurso.Arquivado
        && (c.EhDono || c.EhAdmin || c.Inscrito || (c.Publico && c.Status == StatusCurso.Completo));

    public static IReadOnlyList<string> Calcular(ContextoCurso c)
    {
        if (!PodeVer(c)) return [];

        var acoes = new List<string>();
        var gestor = c.Gestor;
        var estudavel = StatusCurso.Estudavel(c.Status);

        if (!c.Inscrito && estudavel && !c.SomenteLeitura) acoes.Add(Acoes.Inscrever);
        if (c.Inscrito && !c.EhDono) acoes.Add(Acoes.Desinscrever);
        if (gestor && !c.Publico && estudavel) acoes.Add(Acoes.Publicar);
        if (gestor && c.Publico && !c.TemOutrosInscritos) acoes.Add(Acoes.Despublicar);
        // Arquivar: o admin pode em qualquer curso (moderação); o dono, se não houver outros inscritos.
        if (c.EhAdmin || (c.EhDono && !c.TemOutrosInscritos)) acoes.Add(Acoes.Arquivar);
        // Completar e re-gerar mudam o conteúdo e gastam o orçamento: só em cursos da plataforma ou do próprio admin.
        if (c.EhAdmin && gestor && c.Status == StatusCurso.Pronto) acoes.Add(Acoes.Completar);

        // Re-gerar: só quando ninguém além do admin está inscrito (o progresso dos alunos seria afetado).
        if (c.EhAdmin && gestor && !c.TemOutrosInscritos)
        {
            if (c.Status is StatusCurso.Pronto or StatusCurso.Completo or StatusCurso.Falhou) acoes.Add(Acoes.RegerarRoteiro);
            if (c.Status is StatusCurso.Pronto or StatusCurso.Completo) acoes.Add(Acoes.RegerarConteudo);
        }

        // PDF e audiolivro: para o dono (pode compartilhar ou vender) e o admin, com o curso completo.
        if (gestor && c.Status == StatusCurso.Completo)
        {
            acoes.Add(Acoes.BaixarPdf);
            acoes.Add(Acoes.BaixarAudiolivro);
        }

        // Voz da narração: o gestor escolhe antes de o curso começar; depois, o curso inteiro fala com a mesma voz.
        if (gestor && c.VozLivre && !c.SomenteLeitura && c.Status != StatusCurso.Arquivado) acoes.Add(Acoes.EscolherVoz);

        // Ferramenta de depuração: pedidos e respostas da IA, estruturas e fila (só admin).
        if (c.EhAdmin) acoes.Add(Acoes.Inspecionar);

        return acoes;
    }
}

/// <summary>Progresso e desbloqueio sequencial de módulos.</summary>
public static class RegrasProgresso
{
    /// <summary>Um módulo é liberado quando todas as aulas dos módulos anteriores foram concluídas.</summary>
    public static bool[] ModulosLiberados(IReadOnlyList<IReadOnlyList<Guid>> aulasPorModulo, IReadOnlySet<Guid> concluidas)
    {
        var liberados = new bool[aulasPorModulo.Count];
        var anterioresCompletos = true;
        for (var i = 0; i < aulasPorModulo.Count; i++)
        {
            liberados[i] = anterioresCompletos;
            anterioresCompletos &= aulasPorModulo[i].All(concluidas.Contains);
        }
        return liberados;
    }

    public static int Percentual(int concluidas, int total) =>
        total == 0 ? 0 : (int)Math.Round(100.0 * Math.Min(concluidas, total) / total, MidpointRounding.AwayFromZero);
}
