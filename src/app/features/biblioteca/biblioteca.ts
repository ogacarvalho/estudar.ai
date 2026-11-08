import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CursosApi, pluralCursos } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { CursoResumo } from '../../core/api/modelos';
import { SessaoService } from '../../core/auth/sessao.service';
import { AcompanhamentoGeracaoService } from '../../core/geracao/acompanhamento.service';
import { CartaoCurso } from '../../shared/ui/cartao-curso';

type Secao = 'meus' | 'comunidade';

/** Mesmo tempo de --duracao-padrao: o conteúdo antigo termina de esmaecer antes do novo entrar. */
const DURACAO_FADE = 300;
const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Biblioteca: cursos em que o usuário está inscrito e cursos públicos da comunidade. */
@Component({
  selector: 'app-biblioteca',
  imports: [RouterLink, FormsModule, CartaoCurso],
  templateUrl: './biblioteca.html',
  styleUrl: './biblioteca.css',
})
export class Biblioteca {
  private readonly api = inject(CursosApi);
  protected readonly sessao = inject(SessaoService);
  private readonly acompanhamento = inject(AcompanhamentoGeracaoService);
  private buscaPendente: ReturnType<typeof setTimeout> | undefined;

  /** Aba escolhida (o indicador desliza na hora)... */
  readonly secao = signal<Secao>('meus');
  /** ...e aba cujo conteúdo está na tela (troca só quando a lista nova chega, junto com o fade). */
  readonly exibida = signal<Secao>('meus');
  readonly cursos = signal<CursoResumo[] | null>(null);
  readonly busca = signal('');
  readonly erro = signal<string | null>(null);
  readonly trocando = signal(false);
  readonly atualizando = signal(false);
  readonly pluralCursos = pluralCursos;
  /** Na primeira visita sem cursos, abre direto na Comunidade (em vez de uma lista vazia). */
  private primeiraCarga = true;
  private requisicao = 0;

  constructor() {
    // untracked: carregar() lê outros sinais da tela; o efeito só deve reagir à troca de aba.
    effect(() => {
      const secao = this.secao();
      untracked(() => void this.carregar(secao));
    });
    // Um curso em preparo ficou pronto (ou falhou): atualiza a lista sem piscar.
    let primeira = true;
    effect(() => {
      this.acompanhamento.mudancas();
      if (primeira) { primeira = false; return; }
      untracked(() => void this.carregar(this.secao(), 'silencioso'));
    });
  }

  /**
   * Carrega a lista sem "piscar": o conteúdo atual esmaece (troca de aba) ou fica translúcido (busca)
   * enquanto a resposta chega; o novo conteúdo entra com o mesmo movimento.
   */
  async carregar(secao: Secao, motivo: 'aba' | 'busca' | 'silencioso' = 'aba'): Promise<void> {
    const id = ++this.requisicao;
    const temConteudo = this.cursos() !== null || this.erro() !== null;
    const mudouDeAba = secao !== this.exibida();
    if (temConteudo && motivo === 'aba' && mudouDeAba) this.trocando.set(true);
    if (temConteudo && motivo === 'busca') this.atualizando.set(true);

    try {
      const [lista] = await Promise.all([
        secao === 'meus' ? this.api.meus() : this.api.comunidade(this.busca()),
        this.trocando() ? esperar(DURACAO_FADE) : Promise.resolve(),
      ]);
      if (id !== this.requisicao) return;
      if (this.primeiraCarga && secao === 'meus' && lista.length === 0) {
        this.primeiraCarga = false;
        this.secao.set('comunidade');
        return;
      }
      this.primeiraCarga = false;
      this.erro.set(null);
      this.cursos.set(lista);
    } catch (e) {
      if (id !== this.requisicao) return;
      this.erro.set(mensagensDeErro(e)[0]);
    }
    this.exibida.set(secao);
    this.trocando.set(false);
    this.atualizando.set(false);
  }

  /** Busca com pequeno atraso para não consultar a cada tecla. */
  buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.buscaPendente);
    this.buscaPendente = setTimeout(() => this.carregar('comunidade', 'busca'), 300);
  }
}
