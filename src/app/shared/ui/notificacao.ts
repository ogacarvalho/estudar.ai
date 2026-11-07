import { Component, Injectable, inject, signal } from '@angular/core';

/** Notificações discretas ("Aula concluída"): aparecem embaixo, no centro, e somem sozinhas. */
@Injectable({ providedIn: 'root' })
export class NotificacaoService {
  readonly atual = signal<{ id: number; texto: string } | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private contador = 0;

  mostrar(texto: string, duracaoMs = 2600): void {
    clearTimeout(this.temporizador);
    this.atual.set({ id: ++this.contador, texto });
    this.temporizador = setTimeout(() => this.atual.set(null), duracaoMs);
  }
}

@Component({
  selector: 'app-notificacao',
  template: `
    @if (servico.atual(); as n) {
      <div class="notificacao" role="status" aria-live="polite">
        <span class="ponto" aria-hidden="true">✓</span>{{ n.texto }}
      </div>
    }
  `,
  styles: `
    .notificacao {
      position: fixed;
      left: 50%;
      bottom: var(--esp-6);
      z-index: 95;
      display: flex;
      align-items: center;
      gap: var(--esp-2);
      padding: 10px 16px 10px 12px;
      border: 1px solid var(--cor-borda);
      border-radius: var(--raio-total);
      background: color-mix(in srgb, var(--cor-superficie) 92%, transparent);
      backdrop-filter: blur(8px);
      box-shadow: var(--sombra-pilula);
      color: var(--cor-texto);
      font-size: var(--texto-sm);
      font-weight: var(--peso-medio);
      transform: translateX(-50%);
      animation: entrar var(--duracao-padrao) var(--curva-padrao) both;
    }
    .ponto {
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
      border-radius: var(--raio-total);
      background: var(--cor-acao);
      color: #fff;
      font-size: 11px;
    }
    @keyframes entrar { from { opacity: 0; transform: translate(-50%, 8px); } }
  `,
})
export class Notificacao {
  protected readonly servico = inject(NotificacaoService);
}
