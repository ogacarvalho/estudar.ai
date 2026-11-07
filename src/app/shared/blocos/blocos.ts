import { Component, input, signal } from '@angular/core';
import { Bloco } from '../../core/api/modelos';
import { Diagrama, Formula, Markdown } from './renderizadores';

type BlocoExercicio = Extract<Bloco, { tipo: 'exercicio' }>;

/** Exercício interativo: múltipla escolha corrige na hora; aberto/prático revela a resposta. */
@Component({
  selector: 'app-exercicio',
  imports: [Markdown],
  template: `
    <p class="enunciado"><strong>Exercício.</strong> {{ bloco().enunciado }}</p>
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
        <button type="button" class="botao botao-secundario" (click)="revelada.set(true)">Ver resposta</button>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: var(--esp-3); }
    .alternativas { display: grid; gap: var(--esp-2); }
    .alternativa {
      padding: var(--esp-3) var(--esp-4);
      border: 1px solid var(--cor-borda);
      border-radius: var(--raio-md);
      background: var(--cor-superficie);
      color: var(--cor-texto);
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition: border-color var(--duracao-rapida) var(--curva-padrao), background-color var(--duracao-rapida) var(--curva-padrao);
    }
    .alternativa:hover:not(:disabled) { border-color: var(--cor-acao); }
    .alternativa:disabled { cursor: default; }
    .alternativa.certa { border-color: var(--cor-acao); background: var(--cor-acao-suave); }
    .alternativa.errada { border-color: var(--cor-perigo); }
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
  imports: [Markdown, Formula, Diagrama, Exercicio],
  templateUrl: './blocos.html',
  styleUrl: './blocos.css',
  host: { '[class.leitura]': 'leitura()' },
})
export class Blocos {
  readonly blocos = input.required<Bloco[]>();
  readonly leitura = input(false);
}
