import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, signal } from '@angular/core';
import { PlayerAula } from './player-aula';
import { Bloco } from '../../core/api/modelos';
import { Calculadora, Modelo } from './interativos';
import { Codigo } from './codigo';
import { Ouvir } from './ouvir';
import { Diagrama, Formula, ImagemAula, Markdown } from './renderizadores';

type BlocoExercicio = Extract<Bloco, { tipo: 'exercicio' }>;

/** Blocos que não aparecem no modo leitura (que é só para ler). */
const OCULTOS_NA_LEITURA: ReadonlySet<Bloco['tipo']> = new Set(['imagem', 'diagrama', 'calculadora', 'modelo', 'exercicio']);

/** Exercício interativo: múltipla escolha corrige na hora; aberto/prático revela a resposta. */
@Component({
  selector: 'app-exercicio',
  imports: [Markdown],
  template: `
    <h4 class="titulo">Atividade prática</h4>
    @if (bloco().retoma; as aula) { <p class="retoma">Relembrando: {{ aula }}</p> }
    <p class="enunciado">{{ bloco().enunciado }}</p>
    @if (bloco().modalidade === 'multipla_escolha' && bloco().alternativas) {
      <div class="alternativas">
        @for (alt of bloco().alternativas; track alt) {
          <button
            type="button"
            class="alternativa"
            [class.certa]="escolhida() !== null && alt === bloco().resposta"
            [class.errada]="escolhida() === alt && alt !== bloco().resposta"
            [disabled]="escolhida() !== null"
            (click)="escolhida.set(alt)"
          >
            <span>{{ alt }}</span>
            @if (escolhida() !== null && alt === bloco().resposta) { <span class="sinal" aria-label="resposta certa">✓</span> }
            @else if (escolhida() === alt) { <span class="sinal" aria-label="sua resposta">✗</span> }
          </button>
        }
      </div>
      @if (escolhida() !== null) {
        <div class="explicacao surgir">
          <strong [class.acertou]="escolhida() === bloco().resposta">
            {{ escolhida() === bloco().resposta ? 'Você acertou!' : 'Não foi dessa vez — a resposta certa está marcada.' }}
          </strong>
          <app-markdown [texto]="bloco().explicacao" />
          @if (escolhida() !== bloco().resposta) {
            <button type="button" class="botao botao-neutro" (click)="escolhida.set(null)">Tentar de novo</button>
          }
        </div>
      }
    } @else {
      @if (revelada()) {
        <div class="explicacao surgir">
          <strong>Resposta</strong>
          <app-markdown [texto]="bloco().resposta" />
          <app-markdown [texto]="bloco().explicacao" />
        </div>
      } @else {
        <button type="button" class="botao botao-neutro" (click)="revelada.set(true)">Ver resposta</button>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: var(--esp-3); }
    .titulo { margin: 0; font-size: var(--texto-lg); font-weight: var(--peso-forte); letter-spacing: -0.01em; color: var(--cor-texto); }
    :host-context(.leitura) .titulo { font-size: var(--texto-xs); letter-spacing: 0.05em; text-transform: uppercase; color: var(--cor-texto-fraco); }
    .enunciado { color: var(--bloco-pratica-texto); }
    .retoma { margin-top: -4px; font-size: var(--texto-xs); color: var(--cor-texto-suave); }
    :host-context(.leitura) .enunciado { color: var(--cor-texto-2); }
    .alternativas { display: grid; gap: var(--esp-2); }
    .alternativa {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--esp-3);
      padding: var(--esp-3) var(--esp-4);
      border: 1px solid var(--cor-borda);
      border-radius: var(--raio-md);
      background: var(--cor-superficie);
      color: var(--cor-texto);
      font: inherit;
      font-size: var(--texto-sm);
      text-align: left;
      cursor: pointer;
      transition: transform var(--duracao-rapida), border-color var(--duracao-rapida), background-color var(--duracao-rapida);
    }
    .alternativa:hover:not(:disabled) { transform: translateY(-1px); border-color: var(--cor-borda-forte); }
    .alternativa:disabled { cursor: default; }
    .alternativa.certa { border-color: var(--cor-acao-borda); background: var(--cor-acao-fundo); color: var(--cor-acao-texto); }
    .alternativa.errada { border-color: #fecaca; background: #fef2f2; color: #b91c1c; }
    .sinal { flex: none; font-weight: var(--peso-forte); }
    .explicacao { display: grid; gap: var(--esp-2); }
    .explicacao strong { color: var(--cor-texto); }
    .explicacao strong.acertou { color: var(--cor-acao-texto); }
    .botao { justify-self: start; }
  `,
})
export class Exercicio {
  readonly bloco = input.required<BlocoExercicio>();
  readonly escolhida = signal<string | null>(null);
  readonly revelada = signal(false);
}

/**
 * Renderiza a lista de blocos de uma aula. Um único componente para a tela normal e para o modo leitura
 * (variante "leitura" só muda a tipografia, via classe no host).
 */
@Component({
  selector: 'app-blocos',
  imports: [Markdown, Formula, Diagrama, ImagemAula, Exercicio, Calculadora, Modelo, Codigo, Ouvir],
  templateUrl: './blocos.html',
  styleUrl: './blocos.css',
  host: { '[class.leitura]': 'leitura()', '[class.lendo]': 'lendoVisivel()', '(click)': 'aoClicar($event)' },
})
export class Blocos {
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly player = inject(PlayerAula);

  /** Ouvindo: tocar na parte desfocada (fora do bloco que está sendo lido) interrompe a narração. */
  aoClicar(evento: MouseEvent): void {
    if (this.ativo() === null) return;
    const item = (evento.target as Element | null)?.closest('.item');
    if (item && !item.classList.contains('em-foco')) this.player.parar();
  }

  readonly blocos = input.required<Bloco[]>();
  readonly leitura = input(false);
  /** Aula dos blocos: monta o endereço do "ouvir" de cada palavra e fala. */
  readonly aulaId = input<string | null>(null);

  urlOuvir(bloco: number, item: number): string {
    return `/api/aulas/${this.aulaId()}/ouvir/${bloco}/${item}`;
  }
  /** Bloco sendo narrado: fica nítido e os demais levemente desfocados. */
  readonly ativo = input<number | null>(null);

  /** Desfoca o resto só quando o bloco narrado está na tela (no modo leitura, imagens e interativos não aparecem). */
  readonly lendoVisivel = computed(() => {
    const indice = this.ativo();
    const bloco = indice === null ? undefined : this.blocos()[indice];
    return !!bloco && this.visivel(bloco);
  });

  /** O modo leitura é só texto: sem imagens, diagramas e blocos interativos. */
  visivel(bloco: Bloco): boolean {
    return !this.leitura() || !OCULTOS_NA_LEITURA.has(bloco.tipo);
  }

  /** Passos marcados como feitos pelo aluno (chave "bloco:passo"), só nesta visita. */
  readonly passosFeitos = signal<ReadonlySet<string>>(new Set());

  alternarPasso(bloco: number, passo: number): void {
    if (this.leitura() || !document.getSelection()?.isCollapsed) return;   // leitura: lista simples   // selecionando texto (marcar, perguntar): não é um toque
    const chave = `${bloco}:${passo}`;
    this.passosFeitos.update((feitos) => {
      const novo = new Set(feitos);
      if (!novo.delete(chave)) novo.add(chave);
      return novo;
    });
  }

  passoFeito(bloco: number, passo: number): boolean {
    return this.passosFeitos().has(`${bloco}:${passo}`);
  }

  /** "res-er-VA-tion" → sílabas, marcando a tônica (escrita em maiúsculas pelo redator). */
  silabas(texto: string): { texto: string; tonica: boolean }[] {
    return texto.split('-').map((s) => ({ texto: s, tonica: /\p{Lu}/u.test(s) && s === s.toUpperCase() }));
  }

  constructor() {
    // Os blocos surgem (fade + leve subida) quando entram na tela; os que chegam juntos entram em sequência.
    const revelar = new IntersectionObserver((entradas) => {
      let ordem = 0;
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue;
        const item = entrada.target as HTMLElement;
        item.style.setProperty('--atraso', `${Math.min(ordem++, 6) * 70}ms`);
        item.classList.add('revelado');
        revelar.unobserve(item);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    afterRenderEffect(() => {
      this.blocos();
      this.elemento.nativeElement.querySelectorAll<HTMLElement>('.item:not(.revelado)').forEach((item) => revelar.observe(item));
    });
    inject(DestroyRef).onDestroy(() => revelar.disconnect());

    // Acompanha a narração: se o bloco lido sai da tela, rola suavemente até ele.
    effect(() => {
      const indice = this.ativo();
      if (indice === null) return;
      const item = this.elemento.nativeElement.querySelector<HTMLElement>(`[data-bloco="${indice}"]`);
      if (!item) return;
      const caixa = item.getBoundingClientRect();
      const fora = caixa.top < 80 || caixa.bottom > window.innerHeight - 40;
      if (fora) item.scrollIntoView({ behavior: 'smooth', block: caixa.height > window.innerHeight * 0.7 ? 'start' : 'center' });
    });
  }
}
