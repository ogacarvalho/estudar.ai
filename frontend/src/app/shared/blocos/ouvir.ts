import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { PlayerAula } from './player-aula';

/** Só um "ouvir" toca por vez: começar outro para o anterior. */
let tocandoAgora: Ouvir | null = null;

/**
 * Botão "ouvir" de uma palavra, expressão ou fala (vocabulário, pronúncia, diálogo). O áudio é a "leitura" do item
 * na voz da aula, gerada no servidor na primeira vez e guardada. Tocar uma palavra pausa a narração da aula.
 */
@Component({
  selector: 'app-ouvir',
  template: `
    <button
      type="button"
      class="ouvir"
      [class.aguardando]="estado() === 'carregando'"
      [class.tocando]="estado() === 'tocando'"
      [class.falhou]="estado() === 'falhou'"
      [attr.aria-label]="rotulo()"
      [attr.title]="rotulo()"
      (click)="alternar($event)"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path class="corpo" d="M3.5 7.5h2.6L10 4.4v11.2l-3.9-3.1H3.5z" />
        <path class="onda onda-1" d="M12.6 7.6a3.2 3.2 0 0 1 0 4.8" />
        <path class="onda onda-2" d="M14.8 5.4a6.3 6.3 0 0 1 0 9.2" />
      </svg>
    </button>
  `,
  styles: `
    :host { display: inline-flex; vertical-align: middle; }
    .ouvir {
      display: inline-grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--raio-total);
      background: transparent; color: var(--cor-texto-suave); cursor: pointer;
      transition: background var(--duracao-rapida) var(--curva-padrao), color var(--duracao-rapida) var(--curva-padrao), transform var(--duracao-rapida) var(--curva-padrao);
    }
    .ouvir:hover { background: color-mix(in srgb, var(--cor-texto) 7%, transparent); color: var(--cor-texto); }
    .ouvir:active { transform: scale(0.94); }
    .ouvir:focus-visible { outline: 2px solid var(--cor-acao); outline-offset: 2px; }
    svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
    .corpo { fill: currentColor; stroke: none; }
    .onda { transition: opacity var(--duracao-padrao) var(--curva-padrao); }

    /* Carregando: o ícone respira (o Kokoro leva ~1 s na primeira vez). A classe não se chama "carregando": esse é o
       spinner global (styles.css), que transformava o botão numa bolinha girando. */
    .aguardando svg { animation: respirar 1.1s ease-in-out infinite; }
    /* Tocando: verde, e as ondas pulsam em sequência. */
    .tocando { color: var(--cor-acao); background: color-mix(in srgb, var(--cor-acao) 12%, transparent); }
    .tocando:hover { color: var(--cor-acao); }
    .tocando .onda-1 { animation: onda 0.9s ease-in-out infinite; }
    .tocando .onda-2 { animation: onda 0.9s ease-in-out 0.15s infinite; }
    .falhou { color: var(--cor-texto-fraco); }
    @keyframes respirar { 50% { opacity: 0.35; } }
    @keyframes onda { 50% { opacity: 0.25; } }
    @media (prefers-reduced-motion: reduce) { .aguardando svg, .tocando .onda { animation: none; } }
  `,
})
export class Ouvir {
  private readonly player = inject(PlayerAula);
  readonly url = input.required<string>();
  /** O que está sendo ouvido, para o leitor de tela (ex.: "hola"). */
  readonly texto = input('');

  readonly estado = signal<'parado' | 'carregando' | 'tocando' | 'falhou'>('parado');
  readonly rotulo = computed(() => {
    const alvo = this.texto() ? ` ${this.texto()}` : '';
    return { parado: `Ouvir${alvo}`, carregando: 'Carregando áudio…', tocando: 'Parar', falhou: 'Áudio indisponível agora; toque para tentar de novo' }[this.estado()];
  });
  private audio: HTMLAudioElement | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.parar());
  }

  alternar(evento: Event): void {
    evento.stopPropagation();   // não conta como toque no bloco (que interrompe a narração ou marca passos)
    if (this.estado() === 'tocando' || this.estado() === 'carregando') {
      this.parar();
      return;
    }
    if (tocandoAgora && tocandoAgora !== this) tocandoAgora.parar();
    this.player.pausar();   // a narração da aula pausa (e continua de onde parou)
    tocandoAgora = this;

    this.audio ??= new Audio(this.url());
    this.estado.set('carregando');
    this.audio.onplaying = () => this.estado.set('tocando');
    this.audio.onended = () => this.parar();
    this.audio.onerror = () => {
      this.estado.set('falhou');
      this.audio = null;   // na próxima tentativa, pede de novo ao servidor
    };
    this.audio.currentTime = 0;
    void this.audio.play().catch(() => this.estado.set('falhou'));
  }

  parar(): void {
    this.audio?.pause();
    if (this.estado() !== 'falhou') this.estado.set('parado');
    if (tocandoAgora === this) tocandoAgora = null;
  }
}
