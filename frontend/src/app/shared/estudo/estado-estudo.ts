import { computed, signal } from '@angular/core';
import { mensagensDeErro } from '../../core/api/erros';
import { EstudoApi } from '../../core/api/estudo.api';
import { Duvida, LimiteDuvidas, Marcacao, ModoDuvida } from '../../core/api/modelos';
import { TrechoSelecionado } from './trechos';

/** O que o aluno fez numa aula: marcações, notas e a conversa com o professor. */
export class EstadoEstudo {
  readonly marcacoes = signal<Marcacao[]>([]);
  readonly duvidas = signal<Duvida[]>([]);
  readonly limite = signal<LimiteDuvidas | null>(null);
  readonly pensando = signal(false);
  readonly erroProfessor = signal<string | null>(null);

  /** Dúvidas que restam hoje (null = sem limite). */
  readonly restantes = computed(() => {
    const limite = this.limite();
    return limite?.total == null ? null : Math.max(0, limite.total - limite.usadas);
  });

  private aulaId = '';

  constructor(private readonly api: EstudoApi) {}

  async carregar(aulaId: string): Promise<void> {
    this.aulaId = aulaId;
    this.marcacoes.set([]);
    this.duvidas.set([]);
    this.erroProfessor.set(null);
    try {
      const estudo = await this.api.estudo(aulaId);
      if (aulaId !== this.aulaId) return;
      this.marcacoes.set(estudo.marcacoes);
      this.duvidas.set(estudo.duvidas);
      this.limite.set(estudo.limite);
    } catch {
      // Sem as ferramentas de estudo, a aula continua funcionando normalmente.
    }
  }

  async marcar(trecho: TrechoSelecionado, nota: string | null = null): Promise<Marcacao> {
    const marcacao = await this.api.marcar(this.aulaId, { ...trecho, nota });
    this.marcacoes.update((lista) => [...lista, marcacao]);
    return marcacao;
  }

  async salvarNota(marcacao: Marcacao, nota: string | null): Promise<void> {
    const atualizada = await this.api.atualizarNota(marcacao.id, nota);
    this.marcacoes.update((lista) => lista.map((m) => (m.id === atualizada.id ? atualizada : m)));
  }

  async apagar(marcacao: Marcacao): Promise<void> {
    await this.api.apagarMarcacao(marcacao.id);
    this.marcacoes.update((lista) => lista.filter((m) => m.id !== marcacao.id));
  }

  async perguntar(modo: ModoDuvida, trecho: string | null, pergunta: string | null): Promise<boolean> {
    if (this.pensando()) return false;
    this.pensando.set(true);
    this.erroProfessor.set(null);
    const aulaId = this.aulaId;
    try {
      const { duvida, limite } = await this.api.perguntar(aulaId, modo, trecho, pergunta);
      if (aulaId !== this.aulaId) return false;
      this.duvidas.update((lista) => [...lista, duvida]);
      this.limite.set(limite);
      return true;
    } catch (e) {
      this.erroProfessor.set(mensagensDeErro(e)[0]);
      return false;
    } finally {
      this.pensando.set(false);
    }
  }

  async alternarGuardada(duvida: Duvida): Promise<void> {
    const guardada = !duvida.guardada;
    this.duvidas.update((lista) => lista.map((d) => (d.id === duvida.id ? { ...d, guardada } : d)));
    try {
      await this.api.guardarDuvida(duvida.id, guardada);
    } catch {
      this.duvidas.update((lista) => lista.map((d) => (d.id === duvida.id ? { ...d, guardada: !guardada } : d)));
    }
  }
}
