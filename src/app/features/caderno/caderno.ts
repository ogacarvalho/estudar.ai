import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { EstudoApi } from '../../core/api/estudo.api';
import { AulaNoCaderno, Duvida, Marcacao } from '../../core/api/modelos';
import { Markdown } from '../../shared/blocos/renderizadores';
import { NotificacaoService } from '../../shared/ui/notificacao';

const ROTULO_MODO: Record<string, string> = {
  simples: 'Explique de um jeito mais simples',
  exemplo: 'Dê um exemplo',
  analogia: 'Explique com uma analogia',
};

/**
 * Caderno do curso (PRODUTO.md §6.3): trechos marcados, notas e respostas guardadas do professor, na ordem das aulas.
 */
@Component({
  selector: 'app-caderno',
  imports: [RouterLink, Markdown],
  templateUrl: './caderno.html',
  styleUrl: './caderno.css',
})
export class Caderno {
  private readonly cursos = inject(CursosApi);
  private readonly api = inject(EstudoApi);
  private readonly notificacao = inject(NotificacaoService);

  readonly id = input.required<string>();

  readonly titulo = signal('');
  readonly aulas = signal<AulaNoCaderno[] | null>(null);
  readonly erro = signal<string | null>(null);
  /** Marcação com a nota em edição, e o texto sendo escrito. */
  readonly editando = signal<string | null>(null);
  readonly textoNota = signal('');

  readonly total = computed(() => (this.aulas() ?? []).reduce((n, a) => n + a.marcacoes.length + a.duvidas.length, 0));

  constructor() {
    effect(() => void this.carregar(this.id()));
  }

  private async carregar(id: string): Promise<void> {
    this.erro.set(null);
    try {
      const [curso, caderno] = await Promise.all([this.cursos.obter(id), this.api.caderno(id)]);
      this.titulo.set(curso.titulo);
      this.aulas.set(caderno.aulas);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  rotulo(d: Duvida): string {
    return d.modo === 'pergunta' ? d.pergunta ?? '' : ROTULO_MODO[d.modo];
  }

  editar(m: Marcacao): void {
    this.textoNota.set(m.nota ?? '');
    this.editando.set(m.id);
  }

  async salvarNota(m: Marcacao): Promise<void> {
    try {
      const atualizada = await this.api.atualizarNota(m.id, this.textoNota().trim() || null);
      this.substituir(m.aulaId, (a) => ({ ...a, marcacoes: a.marcacoes.map((x) => (x.id === m.id ? atualizada : x)) }));
      this.editando.set(null);
    } catch (e) {
      this.notificacao.mostrar(mensagensDeErro(e)[0]);
    }
  }

  async apagar(m: Marcacao): Promise<void> {
    try {
      await this.api.apagarMarcacao(m.id);
      this.substituir(m.aulaId, (a) => ({ ...a, marcacoes: a.marcacoes.filter((x) => x.id !== m.id) }));
    } catch (e) {
      this.notificacao.mostrar(mensagensDeErro(e)[0]);
    }
  }

  async tirarDoCaderno(d: Duvida): Promise<void> {
    try {
      await this.api.guardarDuvida(d.id, false);
      this.substituir(d.aulaId, (a) => ({ ...a, duvidas: a.duvidas.filter((x) => x.id !== d.id) }));
    } catch (e) {
      this.notificacao.mostrar(mensagensDeErro(e)[0]);
    }
  }

  /** Atualiza uma aula do caderno; aula que fica vazia sai da lista. */
  private substituir(aulaId: string, mudar: (a: AulaNoCaderno) => AulaNoCaderno): void {
    this.aulas.update((lista) => (lista ?? [])
      .map((a) => (a.aulaId === aulaId ? mudar(a) : a))
      .filter((a) => a.marcacoes.length + a.duvidas.length > 0));
  }
}
