import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Símbolos das ferramentas da aula e do modo leitura (traço de 2px, no estilo dos ícones de óculos e caderno). */
export type NomeIcone = 'ouvir' | 'pausar' | 'continuar' | 'professor' | 'sair' | 'tela-cheia' | 'sair-tela-cheia';

/**
 * Um ícone. Ao trocar de símbolo (ouvir → pausar → continuar), o novo entra com um fade curto e leve escala,
 * em vez de trocar seco.
 */
@Component({
  selector: 'app-icone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (nome()) {
      @case ('ouvir') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" /></svg>
      }
      @case ('pausar') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
      }
      @case ('continuar') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" /></svg>
      }
      @case ('professor') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></svg>
      }
      @case ('sair') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
      }
      @case ('tela-cheia') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></svg>
      }
      @case ('sair-tela-cheia') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3" /><path d="M21 8h-3a2 2 0 0 1-2-2V3" /><path d="M3 16h3a2 2 0 0 1 2 2v3" /><path d="M16 21v-3a2 2 0 0 1 2-2h3" /></svg>
      }
    }
  `,
  styles: `
    :host { display: inline-flex; }
    svg {
      width: 100%; height: 100%;
      fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;
      animation: surgir-icone var(--duracao-padrao) var(--curva-padrao);
    }
    @keyframes surgir-icone { from { opacity: 0; transform: scale(0.8); } }
  `,
})
export class Icone {
  readonly nome = input.required<NomeIcone>();
}
