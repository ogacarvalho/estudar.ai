import { Component, input } from '@angular/core';
import { Aviso } from '../../core/api/inspecao.api';

/** Lista de avisos do diagnóstico automático. */
@Component({
  selector: 'app-avisos',
  template: `
    @if (avisos().length === 0) {
      <p class="tudo-certo">✓ {{ vazio() }}</p>
    } @else {
      <ul class="avisos">
        @for (a of avisos(); track $index) {
          <li [class]="a.nivel"><span class="ponto" aria-hidden="true"></span>{{ a.texto }}</li>
        }
      </ul>
    }
  `,
  styles: `
    .tudo-certo { font-size: var(--texto-sm); color: var(--cor-acao-texto); }
    .avisos { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: var(--texto-sm); color: var(--cor-texto-2); }
    li { display: flex; align-items: baseline; gap: var(--esp-2); }
    .ponto { flex: none; width: 7px; height: 7px; border-radius: 50%; transform: translateY(-1px); }
    .atencao .ponto { background: #f59e0b; }
    .info .ponto { background: var(--cor-borda-forte); }
  `,
})
export class Avisos {
  readonly avisos = input.required<Aviso[]>();
  readonly vazio = input('Nenhum problema encontrado pelas verificações automáticas.');
}
