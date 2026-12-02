using CourseAi.Geracao.Professor;

namespace CourseAi.Testes.Geracao;

public class ProfessorTestes
{
    [Fact]
    public void Pergunta_livre_vai_com_o_trecho_selecionado()
    {
        var mensagem = PromptProfessor.Mensagem(ModosDuvida.Pergunta, " juros compostos ", "Por que cresce tão rápido?", []);
        Assert.Equal("Pedido do aluno agora: Sobre este trecho da aula: \"juros compostos\". Por que cresce tão rápido?", mensagem);
    }

    [Fact]
    public void Explicar_de_outro_jeito_vira_um_pedido_claro()
    {
        var mensagem = PromptProfessor.Mensagem(ModosDuvida.Analogia, "taxa Selic", null, []);
        Assert.Contains("\"taxa Selic\"", mensagem);
        Assert.Contains("analogia do dia a dia", mensagem);
    }

    [Fact]
    public void Conversa_anterior_vem_antes_do_pedido_atual()
    {
        var anteriores = new List<TrocaAnterior> { new(ModosDuvida.Pergunta, null, "O que é CDI?", "É a taxa entre bancos.") };
        var mensagem = PromptProfessor.Mensagem(ModosDuvida.Pergunta, null, "E a Selic?", anteriores);
        Assert.True(mensagem.IndexOf("O que é CDI?", StringComparison.Ordinal) < mensagem.IndexOf("E a Selic?", StringComparison.Ordinal));
        Assert.Contains("Você: É a taxa entre bancos.", mensagem);
    }

    [Fact]
    public void Limite_esgota_ao_atingir_o_total_e_admin_nao_tem_limite()
    {
        Assert.True(new LimiteDuvidas(10, 10).Esgotado);
        Assert.False(new LimiteDuvidas(9, 10).Esgotado);
        Assert.False(new LimiteDuvidas(500, null).Esgotado);
    }
}
