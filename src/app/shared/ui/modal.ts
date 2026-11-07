import { Component, HostListener, input, output } from '@angular/core';

/** Modal com fundo desfocado, fade e leve escala. Fecha com Esc ou clique fora. */
@Component({
  selector: 'app-modal',
  template: `
    <div class="fundo" (click)="fechar.emit()"></div>
    <div class="janela cartao" role="dialog" aria-modal="true" [attr.aria-label]="titulo()">
      @if (titulo()) {
        <h2>{{ titulo() }}</h2>
      }
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      display: grid;
      place-items: center;
      padding: var(--esp-6);
      z-index: 50;
    }
    .fundo {
      position: absolute;
      inset: 0;
      background: rgb(0 0 0 / 0.35);
      backdrop-filter: blur(6px);
      animation: aparecer var(--duracao-padrao) var(--curva-padrao) both;
    }
    .janela {
      position: relative;
      width: 100%;
      max-width: 520px;
      max-height: 85vh;
      overflow-y: auto;
      padding: var(--esp-8);
      box-shadow: var(--sombra-lg);
      animation: entrar var(--duracao-lenta) var(--curva-padrao) both;
    }
    h2 { font-size: var(--texto-lg); margin-bottom: var(--esp-4); }
    @keyframes aparecer { from { opacity: 0; } }
    @keyframes entrar { from { opacity: 0; transform: scale(0.98); } }
  `,
})
export class Modal {
  readonly titulo = input<string>('');
  readonly fechar = output<void>();

  @HostListener('document:keydown.escape')
  aoEsc(): void {
    this.fechar.emit();
  }
}
