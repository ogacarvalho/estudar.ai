import { Component, Injectable, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

export type TipoNotificacao = 'sucesso' | 'info' | 'erro';

export interface OpcoesNotificacao {
  tipo?: TipoNotificacao;
  duracaoMs?: number;
  /** Botão opcional dentro do aviso (ex.: "Abrir curso"). */
  acao?: { rotulo: string; link: unknown[] };
}

interface NotificacaoAtual {
  id: number;
  texto: string;
  tipo: TipoNotificacao;
  acao?: { rotulo: string; link: unknown[] };
  saindo: boolean;
}

/** Mesma duração do esmaecer de saída (--duracao-padrao). */
const DURACAO_SAIDA = 300;

/** Notificações discretas ("Aula concluída", "Seu curso está pronto"): aparecem embaixo, no centro, e somem sozinhas. */
@Injectable({ providedIn: 'root' })
export class NotificacaoService {
  readonly atual = signal<NotificacaoAtual | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private contador = 0;

  mostrar(texto: string, opcoes: number | OpcoesNotificacao = {}): void {
    const o: OpcoesNotificacao = typeof opcoes === 'number' ? { duracaoMs: opcoes } : opcoes;
    clearTimeout(this.temporizador);
    this.atual.set({ id: ++this.contador, texto, tipo: o.tipo ?? 'sucesso', acao: o.acao, saindo: false });
    this.temporizador = setTimeout(() => this.fechar(), o.duracaoMs ?? (o.acao ? 9000 : 2600));
  }

  /** Esmaece e depois remove (nada some de uma vez). */
  fechar(): void {
    const atual = this.atual();
    if (!atual || atual.saindo) return;
    clearTimeout(this.temporizador);
    this.atual.set({ ...atual, saindo: true });
    this.temporizador = setTimeout(() => {
      if (this.atual()?.id === atual.id) this.atual.set(null);
    }, DURACAO_SAIDA);
  }
}

@Component({
  selector: 'app-notificacao',
  imports: [RouterLink],
  template: `
    @if (servico.atual(); as n) {
      <div class="notificacao" [class.saindo]="n.saindo" [attr.data-tipo]="n.tipo" role="status" aria-live="polite">
        <span class="ponto" aria-hidden="true">{{ n.tipo === 'erro' ? '!' : n.tipo === 'info' ? 'i' : '✓' }}</span>
        <span class="texto">{{ n.texto }}</span>
        @if (n.acao; as acao) {
          <a class="acao" [routerLink]="acao.link" (click)="servico.fechar()">{{ acao.rotulo }}</a>
        }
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
      max-width: min(560px, calc(100vw - 32px));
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
    .notificacao.saindo { animation: sair var(--duracao-padrao) ease-out forwards; }
    .ponto {
      display: grid;
      flex: none;
      place-items: center;
      width: 20px;
      height: 20px;
      border-radius: var(--raio-total);
      background: var(--cor-acao);
      color: #fff;
      font-size: 11px;
      font-weight: var(--peso-forte);
    }
    [data-tipo='info'] .ponto { background: var(--cor-texto-suave); }
    [data-tipo='erro'] .ponto { background: var(--vermelho-600); }
    .texto { min-width: 0; }
    .acao {
      flex: none;
      margin-left: var(--esp-2);
      padding: 4px 12px;
      border: 1px solid var(--cor-acao-borda);
      border-radius: var(--raio-total);
      background: var(--cor-acao-fundo);
      color: var(--cor-acao-texto);
      font-size: var(--texto-xs);
      transition: background-color var(--duracao-rapida), color var(--duracao-rapida);
    }
    .acao:hover { background: var(--cor-acao); color: #fff; }
    @keyframes entrar { from { opacity: 0; transform: translate(-50%, 8px); } }
    @keyframes sair { to { opacity: 0; transform: translate(-50%, 8px); } }
  `,
})
export class Notificacao {
  protected readonly servico = inject(NotificacaoService);
}
