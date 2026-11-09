using CourseAi.Features.Cursos;

namespace CourseAi.Testes.Cursos;

public class PermissoesCursoTestes
{
    private static ContextoCurso Contexto(
        bool dono = false, bool admin = false, bool inscrito = false, bool outros = false,
        string status = StatusCurso.Pronto, string visibilidade = "privado", bool plataforma = false, bool vozLivre = false) =>
        new(dono, admin, inscrito, outros, status, visibilidade, plataforma, vozLivre);

    [Fact]
    public void Voz_so_e_escolhida_pelo_gestor_antes_de_o_curso_comecar()
    {
        Assert.Contains(Acoes.EscolherVoz, PermissoesCurso.Calcular(Contexto(dono: true, inscrito: true, vozLivre: true)));
        Assert.Contains(Acoes.EscolherVoz, PermissoesCurso.Calcular(Contexto(admin: true, plataforma: true, vozLivre: true)));
        // Já há áudio ou aula concluída: o curso inteiro fica com a mesma voz.
        Assert.DoesNotContain(Acoes.EscolherVoz, PermissoesCurso.Calcular(Contexto(dono: true, inscrito: true)));
        // Aluno inscrito em curso de outra pessoa não escolhe.
        Assert.DoesNotContain(Acoes.EscolherVoz,
            PermissoesCurso.Calcular(Contexto(inscrito: true, visibilidade: "publico", status: StatusCurso.Completo, vozLivre: true)));
        // Admin olhando curso privado de outra pessoa: somente leitura.
        Assert.DoesNotContain(Acoes.EscolherVoz, PermissoesCurso.Calcular(Contexto(admin: true, vozLivre: true)));
    }

    [Fact]
    public void Estranho_nao_ve_curso_privado()
    {
        Assert.False(PermissoesCurso.PodeVer(Contexto()));
        Assert.Empty(PermissoesCurso.Calcular(Contexto()));
    }

    [Fact]
    public void Curso_publico_so_aparece_quando_completo()
    {
        Assert.False(PermissoesCurso.PodeVer(Contexto(visibilidade: "publico", status: StatusCurso.Completando)));
        Assert.True(PermissoesCurso.PodeVer(Contexto(visibilidade: "publico", status: StatusCurso.Completo)));
        Assert.Contains(Acoes.Inscrever, PermissoesCurso.Calcular(Contexto(visibilidade: "publico", status: StatusCurso.Completo)));
    }

    [Fact]
    public void Dono_publica_e_arquiva_mas_nao_se_desinscreve()
    {
        var acoes = PermissoesCurso.Calcular(Contexto(dono: true, inscrito: true));
        Assert.Contains(Acoes.Publicar, acoes);
        Assert.Contains(Acoes.Arquivar, acoes);
        Assert.DoesNotContain(Acoes.Desinscrever, acoes);
        Assert.DoesNotContain(Acoes.Completar, acoes);
    }

    [Fact]
    public void Dono_nao_arquiva_nem_despublica_com_outros_inscritos()
    {
        var acoes = PermissoesCurso.Calcular(Contexto(dono: true, inscrito: true, outros: true, visibilidade: "publico", status: StatusCurso.Completo));
        Assert.DoesNotContain(Acoes.Arquivar, acoes);
        Assert.DoesNotContain(Acoes.Despublicar, acoes);
    }

    [Fact]
    public void Admin_arquiva_sempre_e_completa_curso_da_plataforma()
    {
        var acoes = PermissoesCurso.Calcular(Contexto(admin: true, outros: true, plataforma: true));
        Assert.Contains(Acoes.Arquivar, acoes);
        Assert.Contains(Acoes.Completar, acoes);
    }

    [Fact]
    public void Admin_so_le_curso_privado_de_outra_pessoa()
    {
        var c = Contexto(admin: true);
        Assert.True(c.SomenteLeitura);
        Assert.True(PermissoesCurso.PodeVer(c));
        // Só moderação e depuração: nada que mude o conteúdo, gaste orçamento ou o inscreva.
        Assert.Equal([Acoes.Arquivar, Acoes.Inspecionar], PermissoesCurso.Calcular(c));
    }

    [Fact]
    public void Admin_estuda_curso_publico_completo_como_qualquer_usuario()
    {
        var c = Contexto(admin: true, visibilidade: "publico", status: StatusCurso.Completo);
        Assert.False(c.SomenteLeitura);
        Assert.Contains(Acoes.Inscrever, PermissoesCurso.Calcular(c));
        Assert.DoesNotContain(Acoes.RegerarConteudo, PermissoesCurso.Calcular(c));
    }

    [Fact]
    public void Admin_regera_o_proprio_curso()
    {
        var acoes = PermissoesCurso.Calcular(Contexto(admin: true, dono: true, inscrito: true));
        Assert.Contains(Acoes.RegerarRoteiro, acoes);
        Assert.Contains(Acoes.Completar, acoes);
    }

    [Fact]
    public void So_admin_inspeciona()
    {
        Assert.Contains(Acoes.Inspecionar, PermissoesCurso.Calcular(Contexto(admin: true, status: StatusCurso.Falhou)));
        Assert.DoesNotContain(Acoes.Inspecionar, PermissoesCurso.Calcular(Contexto(dono: true, inscrito: true)));
    }

    [Fact]
    public void Aluno_inscrito_pode_se_desinscrever()
    {
        var acoes = PermissoesCurso.Calcular(Contexto(inscrito: true, visibilidade: "publico", status: StatusCurso.Completo));
        Assert.Equal([Acoes.Desinscrever], acoes);
    }

    [Fact]
    public void Curso_arquivado_some_para_todos()
    {
        Assert.False(PermissoesCurso.PodeVer(Contexto(dono: true, admin: true, status: StatusCurso.Arquivado)));
    }
}

public class RegrasProgressoTestes
{
    private static readonly Guid A1 = Guid.NewGuid(), A2 = Guid.NewGuid(), B1 = Guid.NewGuid(), C1 = Guid.NewGuid();
    private static readonly IReadOnlyList<IReadOnlyList<Guid>> Modulos = [[A1, A2], [B1], [C1]];

    [Fact]
    public void Primeiro_modulo_sempre_liberado()
    {
        Assert.Equal([true, false, false], RegrasProgresso.ModulosLiberados(Modulos, new HashSet<Guid>()));
    }

    [Fact]
    public void Modulo_libera_so_com_anterior_completo()
    {
        Assert.Equal([true, false, false], RegrasProgresso.ModulosLiberados(Modulos, new HashSet<Guid> { A1 }));
        Assert.Equal([true, true, false], RegrasProgresso.ModulosLiberados(Modulos, new HashSet<Guid> { A1, A2 }));
        Assert.Equal([true, true, true], RegrasProgresso.ModulosLiberados(Modulos, new HashSet<Guid> { A1, A2, B1 }));
    }

    [Theory]
    [InlineData(0, 0, 0)]
    [InlineData(1, 3, 33)]
    [InlineData(2, 3, 67)]
    [InlineData(3, 3, 100)]
    [InlineData(5, 3, 100)]
    public void Percentual_arredondado(int concluidas, int total, int esperado)
    {
        Assert.Equal(esperado, RegrasProgresso.Percentual(concluidas, total));
    }
}
