import { Component, HostListener, input, output } from '@angular/core';

/** Modal com fundo desfocado e entrada suave. Fecha com Esc ou clique fora. */
@Component({
  selector: 'app-modal',
  template: `
    <div class="fundo" (click)="fechar.emit()"></div>
    <div class="janela" role="dialog" aria-modal="true" [attr.aria-label]="titulo()" [style.max-width.px]="largura()">
      @if (titulo()) {
        <h2>{{ titulo() }}</h2>
      }
      <ng-content />
    </div>
  `,
  styles: `
    :host { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: var(--esp-6); }
    .fundo {
      position: absolute;
      inset: 0;
      background: rgba(255, 255, 255, 0.55);
      backdrop-filter: blur(6px);
      animation: aparecer var(--duracao-padrao) ease-out both;
    }
    :host-context([data-tema="escuro"]) .fundo { background: rgba(0, 0, 0, 0.45); }
    .janela {
      position: relative;
      display: grid;
      gap: var(--esp-3);
      width: 100%;
      max-width: 520px;
      max-height: 85vh;
      overflow-y: auto;
      padding: var(--esp-6);
      border: 1px solid var(--cor-borda);
      border-radius: var(--raio-xl);
      background: var(--cor-superficie);
      box-shadow: var(--sombra-destaque-hover);
      animation: entrar var(--duracao-padrao) ease-out both;
    }
    h2 { font-size: var(--texto-xl); }
    @keyframes entrar { from { opacity: 0; transform: translateY(8px) scale(0.985); } }
  `,
})
export class Modal {
  readonly titulo = input<string>('');
  /** Largura máxima da janela (padrão 520px; o mapa do curso usa mais). */
  readonly largura = input<number>(520);
  readonly fechar = output<void>();

  @HostListener('document:keydown.escape', ['$event'])
  aoEsc(evento: Event): void {
    evento.preventDefault();   // o Esc fechou o modal: não deve também voltar de tela
    this.fechar.emit();
  }
}
