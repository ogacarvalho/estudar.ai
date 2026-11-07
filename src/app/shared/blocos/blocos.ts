import { Component, input, signal } from '@angular/core';
import { Bloco } from '../../core/api/modelos';
import { Diagrama, Formula, ImagemAula, Markdown } from './renderizadores';

type BlocoExercicio = Extract<Bloco, { tipo: 'exercicio' }>;

/** Exercício interativo: múltipla escolha corrige na hora; aberto/prático revela a resposta. */
@Component({
  selector: 'app-exercicio',
  imports: [Markdown],
  template: `
    <h4 class="titulo">Atividade prática</h4>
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
          >{{ alt }}</button>
        }
      </div>
      @if (escolhida() !== null) {
        <div class="explicacao surgir">
          <strong>{{ escolhida() === bloco().resposta ? 'Isso mesmo!' : 'Quase.' }}</strong>
          <app-markdown [texto]="bloco().explicacao" />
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
    :host-context(.leitura) .enunciado { color: var(--cor-texto-2); }
    .alternativas { display: grid; gap: var(--esp-2); }
    .alternativa {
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
    .explicacao { display: grid; gap: var(--esp-2); }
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
  imports: [Markdown, Formula, Diagrama, ImagemAula, Exercicio],
  templateUrl: './blocos.html',
  styleUrl: './blocos.css',
  host: { '[class.leitura]': 'leitura()' },
})
export class Blocos {
  readonly blocos = input.required<Bloco[]>();
  readonly leitura = input(false);
}
