import { Component, DestroyRef, ElementRef, NgZone, effect, inject, input, signal, viewChild } from '@angular/core';
import { EstudoApi } from '../../core/api/estudo.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Marcacao, ModoDuvida } from '../../core/api/modelos';
import { NotificacaoService } from '../ui/notificacao';
import { EstadoEstudo } from './estado-estudo';
import { PainelProfessor } from './painel-professor';
import { TrechoSelecionado, intervaloDoTrecho, trechoDaSelecao } from './trechos';
import { Visivel } from './visivel';

/** Onde o menu flutuante aparece: centro horizontal e a borda (de cima ou de baixo) do trecho. */
interface Posicao { x: number; y: number; abaixo: boolean }

type Menu =
  | { tipo: 'selecao'; trecho: TrechoSelecionado; posicao: Posicao; explicar: boolean }
  | { tipo: 'marcacao'; marcacao: Marcacao; posicao: Posicao };

interface EditorNota { marcacao: Marcacao | null; trecho: TrechoSelecionado; texto: string; posicao: Posicao }

const NOME_MARCA = 'courseai-marca';
const NOME_NOTA = 'courseai-nota';

/**
 * Ferramentas de estudo de uma aula (PRODUTO.md §6.1 a §6.3), usadas na tela da aula e no modo leitura:
 * selecionar um trecho abre o menu (marcar, anotar, perguntar, explicar de outro jeito); as marcações aparecem
 * como marca-texto (CSS Custom Highlight API: não mexe no HTML da aula); o professor abre num painel lateral.
 */
@Component({
  selector: 'app-ferramentas-estudo',
  imports: [PainelProfessor],
  template: `
    @if (menu.valor(); as m) {
      <div
        class="flutuante menu"
        role="toolbar"
        aria-label="Ferramentas do trecho"
        [class.abaixo]="m.posicao.abaixo"
        [class.fechando]="menu.fechando()"
        [style.left.px]="m.posicao.x"
        [style.top.px]="m.posicao.y"
        (pointerdown)="$event.preventDefault()"
      >
        @if (m.tipo === 'selecao') {
          @if (!m.explicar) {
            <button type="button" (click)="marcar(m.trecho)">Marcar</button>
            <button type="button" (click)="anotar(m.trecho, m.posicao)">Anotar</button>
            <button type="button" (click)="perguntarSobre(m.trecho.trecho)">Perguntar</button>
            <button type="button" (click)="mostrarExplicar()">Explicar de outro jeito ›</button>
          } @else {
            <span class="rotulo">Explicar:</span>
            <button type="button" (click)="explicar('simples', m.trecho.trecho)">mais simples</button>
            <button type="button" (click)="explicar('exemplo', m.trecho.trecho)">com um exemplo</button>
            <button type="button" (click)="explicar('analogia', m.trecho.trecho)">com uma analogia</button>
          }
        } @else {
          @if (m.marcacao.nota) { <p class="nota-previa">{{ m.marcacao.nota }}</p> }
          <div class="acoes">
            <button type="button" (click)="editarNota(m.marcacao, m.posicao)">{{ m.marcacao.nota ? 'Editar nota' : 'Anotar' }}</button>
            <button type="button" (click)="perguntarSobre(m.marcacao.trecho)">Perguntar</button>
            <button type="button" class="perigo" (click)="remover(m.marcacao)">Remover</button>
          </div>
        }
      </div>
    }

    @if (editor.valor(); as e) {
      <form
        class="flutuante editor"
        [class.abaixo]="e.posicao.abaixo"
        [class.fechando]="editor.fechando()"
        [style.left.px]="e.posicao.x"
        [style.top.px]="e.posicao.y"
        (submit)="$event.preventDefault(); salvarNota()"
      >
        <blockquote>{{ e.trecho.trecho }}</blockquote>
        <textarea
          #campoNota
          class="campo"
          rows="3"
          maxlength="2000"
          placeholder="Sua nota sobre este trecho..."
          [value]="e.texto"
          (input)="atualizarTextoNota($any($event.target).value)"
          (keydown.enter)="aoEnterNota($any($event))"
        ></textarea>
        <div class="botoes">
          <button type="button" class="botao botao-neutro" (click)="editor.fechar()">Cancelar</button>
          <button type="submit" class="botao botao-acao" [disabled]="!e.texto.trim() && !e.marcacao?.nota">Salvar</button>
        </div>
      </form>
    }

    @if (painel.valor() !== null) {
      <app-painel-professor
        [estudo]="estudo"
        [trecho]="trechoPainel()"
        [fechando]="painel.fechando()"
        (fechar)="painel.fechar()"
        (removerTrecho)="trechoPainel.set(null)"
        (enviada)="trechoPainel.set(null)"
      />
    }
  `,
  styles: `
    .flutuante {
      position: fixed;
      z-index: 80;
      transform: translate(-50%, calc(-100% - 10px));
      border: 1px solid var(--cor-borda);
      border-radius: var(--raio-md);
      background: var(--cor-superficie);
      box-shadow: var(--sombra-md);
      animation: entrar var(--duracao-rapida) ease-out both;
    }
    .flutuante.abaixo { transform: translate(-50%, 10px); }
    .flutuante.fechando { animation: sair var(--duracao-rapida) ease-in both; }
    @keyframes entrar { from { opacity: 0; margin-top: 4px; } }
    @keyframes sair { to { opacity: 0; margin-top: 4px; } }

    .menu { display: flex; flex-wrap: wrap; align-items: center; max-width: min(560px, calc(100vw - 16px)); padding: 4px; }
    .menu button { padding: 6px 10px; border: 0; border-radius: var(--raio-sm); background: none; color: var(--cor-texto-2); font: inherit; font-size: var(--texto-sm); white-space: nowrap; cursor: pointer; transition: background-color var(--duracao-rapida), color var(--duracao-rapida); }
    .menu button:hover { background: var(--cor-acao-fundo); color: var(--cor-acao-texto); }
    .menu button.perigo:hover { background: #fef2f2; color: #b91c1c; }
    .rotulo { padding: 0 6px 0 10px; font-size: var(--texto-xs); color: var(--cor-texto-suave); }
    .menu .acoes { display: flex; flex-wrap: wrap; }
    .nota-previa { width: 100%; max-width: 360px; margin: 0; padding: 8px 10px 6px; font-size: var(--texto-sm); line-height: 1.5; color: var(--cor-texto); white-space: pre-wrap; border-bottom: 1px solid var(--cor-borda); }

    .editor { display: grid; gap: var(--esp-2); width: min(360px, calc(100vw - 16px)); padding: var(--esp-3); }
    .editor blockquote { margin: 0; padding-left: var(--esp-2); border-left: 2px solid var(--cor-borda-forte); font-size: var(--texto-xs); color: var(--cor-texto-suave); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .editor textarea { resize: vertical; min-height: 72px; font-size: var(--texto-sm); line-height: 1.5; }
    .botoes { display: flex; justify-content: flex-end; gap: var(--esp-2); }
    .botoes .botao { padding: 6px 12px; font-size: var(--texto-sm); }
  `,
})
export class FerramentasEstudo {
  private readonly zona = inject(NgZone);
  private readonly notificacao = inject(NotificacaoService);

  readonly aulaId = input.required<string>();
  /** Elemento que contém os blocos da aula (cada bloco com data-bloco). */
  readonly container = input.required<HTMLElement>();

  readonly estudo = new EstadoEstudo(inject(EstudoApi));
  readonly menu = new Visivel<Menu>();
  readonly editor = new Visivel<EditorNota>();
  readonly painel = new Visivel<true>();
  readonly trechoPainel = signal<string | null>(null);

  private readonly campoNota = viewChild<ElementRef<HTMLTextAreaElement>>('campoNota');
  /** Intervalo de cada marcação na aula atual (para saber em qual marcação o aluno tocou). */
  private intervalos = new Map<string, Range>();
  private intervaloMenu: Range | null = null;
  private temporizadorSelecao: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      this.fecharTudo(true);
      void this.estudo.carregar(this.aulaId());
    });

    // Marca-texto: redesenha quando as marcações mudam e quando o HTML da aula muda (imagens chegando, re-render).
    effect((aoLimpar) => {
      this.estudo.marcacoes();
      const container = this.container();
      this.desenharMarcacoes();
      const observador = new MutationObserver(() => this.desenharMarcacoes());
      observador.observe(container, { childList: true, subtree: true, characterData: true });
      aoLimpar(() => observador.disconnect());
    });

    effect(() => {
      if (this.campoNota()) setTimeout(() => this.campoNota()?.nativeElement.focus({ preventScroll: true }), 30);
    });

    // Eventos de documento fora da zona do Angular: seleção e rolagem disparam muito.
    const aoMudarSelecao = () => {
      clearTimeout(this.temporizadorSelecao);
      this.temporizadorSelecao = setTimeout(() => this.zona.run(() => this.lerSelecao()), 180);
    };
    const aoClicar = (evento: MouseEvent) => this.zona.run(() => this.aoClicar(evento));
    const aoRolar = () => { if (this.menu.valor() || this.editor.valor()) this.zona.run(() => this.reposicionar()); };
    const aoTeclar = (evento: KeyboardEvent) => this.zona.run(() => this.aoTeclar(evento));
    this.zona.runOutsideAngular(() => {
      document.addEventListener('selectionchange', aoMudarSelecao);
      document.addEventListener('click', aoClicar);
      window.addEventListener('scroll', aoRolar, { passive: true, capture: true });
      document.addEventListener('keydown', aoTeclar, true);   // captura: o Esc fecha daqui antes de voltar de tela
    });
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('selectionchange', aoMudarSelecao);
      document.removeEventListener('click', aoClicar);
      window.removeEventListener('scroll', aoRolar, { capture: true });
      document.removeEventListener('keydown', aoTeclar, true);
      clearTimeout(this.temporizadorSelecao);
      CSS.highlights?.delete(NOME_MARCA);
      CSS.highlights?.delete(NOME_NOTA);
    });
  }

  /** Há algo aberto por cima da aula (menu do trecho, nota ou professor)? */
  algoAberto(): boolean {
    return this.menu.aberto || this.editor.aberto || this.painel.aberto;
  }

  /** Fecha, com fade, o que estiver aberto por cima da aula (o Esc da tela cheia do modo leitura). */
  fecharSobreposicoes(): void {
    if (this.editor.aberto) this.editor.fechar();
    else if (this.menu.aberto) this.menu.fechar();
    else this.painel.fechar();
  }

  /** Abre o professor sem trecho (botão da aula). */
  abrirProfessor(): void {
    this.painel.abrir(true);
  }

  alternarProfessor(): void {
    if (this.painel.aberto) this.painel.fechar();
    else this.painel.abrir(true);
  }

  // ── Seleção ──

  private lerSelecao(): void {
    if (this.editor.valor()) return;   // escrevendo uma nota: a seleção do campo não abre o menu
    const selecao = document.getSelection();
    if (!selecao || selecao.isCollapsed || selecao.rangeCount === 0) {
      if (this.menu.valor()?.tipo === 'selecao') this.menu.fechar();
      return;
    }
    const intervalo = selecao.getRangeAt(0);
    const trecho = trechoDaSelecao(intervalo, this.container());
    if (!trecho) {
      if (this.menu.valor()?.tipo === 'selecao') this.menu.fechar();
      return;
    }
    this.intervaloMenu = intervalo.cloneRange();
    this.menu.abrir({ tipo: 'selecao', trecho, posicao: this.posicaoDe(intervalo), explicar: false });
  }

  /** Toque numa marcação (sem selecionar texto): abre o menu dela, com a nota. */
  private aoClicar(evento: MouseEvent): void {
    const alvo = evento.target as Node | null;
    if (!alvo || !this.container().contains(alvo)) return;
    if (!document.getSelection()?.isCollapsed) return;
    const ponto = pontoDoClique(evento.clientX, evento.clientY);
    if (!ponto) return;
    for (const [id, intervalo] of this.intervalos) {
      if (contemPonto(intervalo, ponto.no, ponto.offset)) {
        const marcacao = this.estudo.marcacoes().find((m) => m.id === id);
        if (!marcacao) return;
        this.intervaloMenu = intervalo;
        this.menu.abrir({ tipo: 'marcacao', marcacao, posicao: this.posicaoDe(intervalo) });
        return;
      }
    }
    if (this.menu.valor()?.tipo === 'marcacao') this.menu.fechar();
  }

  private aoTeclar(evento: KeyboardEvent): void {
    if (evento.key !== 'Escape') return;
    if (this.editor.aberto) this.editor.fechar();
    else if (this.menu.aberto) { this.menu.fechar(); document.getSelection()?.removeAllRanges(); }
    else if (this.painel.aberto) this.painel.fechar();
    else return;
    evento.preventDefault();
    evento.stopPropagation();
  }

  mostrarExplicar(): void {
    const m = this.menu.valor();
    if (m?.tipo === 'selecao') this.menu.abrir({ ...m, explicar: true });
  }

  // ── Ações ──

  async marcar(trecho: TrechoSelecionado): Promise<void> {
    this.fecharMenuELimpar();
    try {
      await this.estudo.marcar(trecho);
    } catch (e) {
      this.notificacao.mostrar(mensagensDeErro(e)[0]);
    }
  }

  anotar(trecho: TrechoSelecionado, posicao: Posicao): void {
    this.menu.fechar();
    this.editor.abrir({ marcacao: null, trecho, texto: '', posicao });
  }

  editarNota(marcacao: Marcacao, posicao: Posicao): void {
    this.menu.fechar();
    this.editor.abrir({ marcacao, trecho: marcacao, texto: marcacao.nota ?? '', posicao });
  }

  atualizarTextoNota(texto: string): void {
    const e = this.editor.valor();
    if (e) this.editor.valor.set({ ...e, texto });
  }

  aoEnterNota(evento: KeyboardEvent): void {
    if ((evento.metaKey || evento.ctrlKey) && !evento.isComposing) {
      evento.preventDefault();
      void this.salvarNota();
    }
  }

  async salvarNota(): Promise<void> {
    const e = this.editor.valor();
    if (!e) return;
    const texto = e.texto.trim() || null;
    this.editor.fechar();
    document.getSelection()?.removeAllRanges();
    try {
      if (e.marcacao) await this.estudo.salvarNota(e.marcacao, texto);
      else if (texto) await this.estudo.marcar(e.trecho, texto);
      this.notificacao.mostrar('Nota guardada no caderno');
    } catch (erro) {
      this.notificacao.mostrar(mensagensDeErro(erro)[0]);
    }
  }

  async remover(marcacao: Marcacao): Promise<void> {
    this.menu.fechar();
    try {
      await this.estudo.apagar(marcacao);
    } catch (e) {
      this.notificacao.mostrar(mensagensDeErro(e)[0]);
    }
  }

  perguntarSobre(trecho: string): void {
    this.fecharMenuELimpar();
    this.trechoPainel.set(trecho);
    this.painel.abrir(true);
  }

  explicar(modo: ModoDuvida, trecho: string): void {
    this.fecharMenuELimpar();
    this.trechoPainel.set(null);
    this.painel.abrir(true);
    void this.estudo.perguntar(modo, trecho, null);
  }

  // ── Apoio ──

  private fecharMenuELimpar(): void {
    this.menu.fechar();
    document.getSelection()?.removeAllRanges();
  }

  private fecharTudo(imediato = false): void {
    if (imediato) {
      this.menu.valor.set(null);
      this.editor.valor.set(null);
    } else {
      this.menu.fechar();
      this.editor.fechar();
    }
  }

  private reposicionar(): void {
    if (!this.intervaloMenu) return;
    const posicao = this.posicaoDe(this.intervaloMenu);
    const m = this.menu.valor();
    if (m) this.menu.valor.set({ ...m, posicao });
    const e = this.editor.valor();
    if (e) this.editor.valor.set({ ...e, posicao });
  }

  /** Acima do trecho; abaixo se não houver espaço em cima ou em telas de toque (onde o menu do sistema fica em cima). */
  private posicaoDe(intervalo: Range): Posicao {
    const caixa = intervalo.getBoundingClientRect();
    const toque = matchMedia('(pointer: coarse)').matches;
    const abaixo = toque || caixa.top < 140;
    const margem = Math.min(180, window.innerWidth / 2 - 8);
    const x = Math.min(Math.max(caixa.left + caixa.width / 2, margem), window.innerWidth - margem);
    return { x, y: abaixo ? caixa.bottom : caixa.top, abaixo };
  }

  private desenharMarcacoes(): void {
    const container = this.container();
    this.intervalos = new Map();
    const simples: Range[] = [];
    const comNota: Range[] = [];
    for (const m of this.estudo.marcacoes()) {
      const intervalo = intervaloDoTrecho(container, m);
      if (!intervalo) continue;
      this.intervalos.set(m.id, intervalo);
      (m.nota ? comNota : simples).push(intervalo);
    }
    if (typeof Highlight === 'undefined' || !CSS.highlights) return;
    CSS.highlights.set(NOME_MARCA, new Highlight(...simples));
    CSS.highlights.set(NOME_NOTA, new Highlight(...comNota));
  }
}

function pontoDoClique(x: number, y: number): { no: Node; offset: number } | null {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  const posicao = doc.caretPositionFromPoint?.(x, y);
  if (posicao) return { no: posicao.offsetNode, offset: posicao.offset };
  const intervalo = document.caretRangeFromPoint?.(x, y);
  return intervalo ? { no: intervalo.startContainer, offset: intervalo.startOffset } : null;
}

function contemPonto(intervalo: Range, no: Node, offset: number): boolean {
  try {
    return intervalo.isPointInRange(no, offset);
  } catch {
    return false;
  }
}
