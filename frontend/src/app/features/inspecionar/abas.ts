import { Component, computed, input, output } from '@angular/core';

export interface OpcaoAba { id: string; rotulo: string; contador?: number | null; alerta?: boolean; }

/** Controle segmentado com destaque deslizante (mesmo movimento das abas da biblioteca), para N abas. */
@Component({
  selector: 'app-abas',
  template: `
    <div class="abas" role="tablist" [class.pequenas]="pequenas()" [style.--n]="opcoes().length" [style.--i]="indice()">
      <span class="indicador" aria-hidden="true"></span>
      @for (o of opcoes(); track o.id) {
        <button role="tab" type="button" class="aba" [class.ativa]="o.id === valor()" [attr.aria-selected]="o.id === valor()" (click)="escolher.emit(o.id)">
          {{ o.rotulo }}
          @if (o.contador !== undefined && o.contador !== null) { <span class="contador" [class.alerta]="o.alerta">{{ o.contador }}</span> }
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; overflow-x: auto; scrollbar-width: none; }
    .abas {
      position: relative;
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(max-content, 1fr));
      padding: 3px;
      border: 1px solid var(--cor-borda);
      border-radius: var(--raio-total);
      background: var(--cor-superficie-2);
    }
    .indicador {
      position: absolute;
      top: 3px; bottom: 3px; left: 3px;
      width: calc((100% - 6px) / var(--n));
      border: 1px solid var(--cor-acao-borda);
      border-radius: var(--raio-total);
      background: var(--cor-acao-fundo);
      transform: translateX(calc(var(--i) * 100%));
      transition: transform var(--duracao-padrao) var(--curva-padrao);
    }
    .aba {
      position: relative;
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 6px 14px;
      border: 0; background: transparent;
      color: var(--cor-texto-suave);
      font: inherit; font-size: var(--texto-xs); font-weight: var(--peso-medio);
      white-space: nowrap; cursor: pointer;
      transition: color var(--duracao-padrao);
    }
    .aba:hover { color: var(--cor-texto); }
    .aba.ativa { color: var(--cor-acao-texto); }
    .pequenas .aba { padding: 4px 12px; }
    .contador {
      min-width: 18px; padding: 0 5px; border-radius: var(--raio-total);
      background: var(--cor-superficie-3); color: var(--cor-texto-suave);
      font-size: 10px; line-height: 16px; text-align: center;
      transition: background-color var(--duracao-padrao), color var(--duracao-padrao);
    }
    .contador.alerta { background: rgba(245, 158, 11, 0.16); color: #b45309; }
  `,
})
export class Abas {
  readonly opcoes = input.required<OpcaoAba[]>();
  readonly valor = input.required<string>();
  readonly pequenas = input(false);
  readonly escolher = output<string>();
  readonly indice = computed(() => Math.max(0, this.opcoes().findIndex((o) => o.id === this.valor())));
}
