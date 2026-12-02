import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { NotificacaoService } from '../../shared/ui/notificacao';
import { comoTexto, numero, tokensEstimados } from './formatos';

const ALTURA_RECOLHIDA = 320;

/** Texto ou JSON em fonte monoespaçada, com cópia e expansão suave. */
@Component({
  selector: 'app-codigo',
  template: `
    <section class="codigo">
      <header class="codigo-topo">
        <span class="codigo-titulo">{{ titulo() }}</span>
        <span class="codigo-meta">{{ meta() }}</span>
        <span class="espaco"></span>
        <button type="button" class="botao botao-texto" (click)="copiar()">Copiar</button>
        @if (longo()) {
          <button type="button" class="botao botao-texto" (click)="alternar()">{{ expandido() ? 'Recolher' : 'Expandir' }}</button>
        }
      </header>
      <pre #pre [class.recolhido]="longo() && !expandido()" [style.max-height.px]="alturaMaxima()">{{ texto() }}</pre>
    </section>
  `,
  styles: `
    .codigo { overflow: hidden; border: 1px solid var(--cor-borda); border-radius: var(--raio-md); background: var(--cor-superficie-2); }
    .codigo-topo { display: flex; align-items: center; gap: var(--esp-3); padding: 6px var(--esp-3); border-bottom: 1px solid var(--cor-borda); }
    .codigo-titulo { font-size: var(--texto-xs); font-weight: var(--peso-forte); color: var(--cor-texto-2); }
    .codigo-meta { font-size: var(--texto-xs); color: var(--cor-texto-fraco); }
    .espaco { flex: 1; }
    .botao-texto { font-size: var(--texto-xs); }
    pre {
      position: relative;
      margin: 0; padding: var(--esp-3);
      overflow: auto;
      font-family: var(--fonte-mono); font-size: 12px; line-height: 1.55;
      color: var(--cor-texto-2);
      white-space: pre-wrap; word-break: break-word;
      transition: max-height var(--duracao-lenta) var(--curva-padrao);
    }
    pre.recolhido { overflow: hidden; mask-image: linear-gradient(to bottom, #000 75%, transparent); }
  `,
})
export class Codigo {
  private readonly notificacao = inject(NotificacaoService);
  private readonly pre = viewChild.required<ElementRef<HTMLPreElement>>('pre');

  readonly titulo = input('');
  readonly valor = input<unknown>(null);
  readonly expandido = signal(false);
  private readonly alturaAberta = signal(ALTURA_RECOLHIDA);

  readonly texto = computed(() => comoTexto(this.valor()));
  readonly longo = computed(() => this.texto().split('\n').length > 18 || this.texto().length > 2400);
  readonly meta = computed(() => {
    const t = this.texto();
    return `${numero(t.length)} caracteres · ≈ ${numero(tokensEstimados(t))} tokens`;
  });
  readonly alturaMaxima = computed(() => (!this.longo() ? null : this.expandido() ? this.alturaAberta() : ALTURA_RECOLHIDA));

  alternar(): void {
    this.alturaAberta.set(this.pre().nativeElement.scrollHeight);
    this.expandido.update((v) => !v);
  }

  async copiar(): Promise<void> {
    await navigator.clipboard.writeText(this.texto());
    this.notificacao.mostrar(`${this.titulo() || 'Conteúdo'} copiado`);
  }
}
