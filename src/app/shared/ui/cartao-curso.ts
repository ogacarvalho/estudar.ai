import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatarDuracao, rotuloOrigem } from '../../core/api/cursos.api';
import { CursoResumo } from '../../core/api/modelos';

/** Cartão de curso no estilo do catálogo original, com a capa no topo. */
@Component({
  selector: 'app-cartao-curso',
  imports: [RouterLink],
  template: `
    <article class="cartao-curso cartao">
      @if (curso().capaUrl) {
        <img class="capa" [src]="curso().capaUrl" alt="" loading="lazy" />
      } @else {
        <!-- Sem capa (ainda gerando ou curso antigo): capa neutra, para a grade ficar alinhada. -->
        <div class="capa capa-neutra" [class.em-preparo]="emPreparo()" aria-hidden="true"><span>{{ curso().titulo.charAt(0) }}</span></div>
      }
      <p class="sobretitulo">{{ curso().genero }} • {{ origem() }}</p>
      <h2>{{ curso().titulo }}</h2>
      <p class="descricao">{{ emPreparo() ? 'Estamos preparando este curso. Avisaremos quando estiver pronto.' : curso().descricao }}</p>
      <div class="rodape">
        @if (curso().inscrito && curso().status !== 'gerando_roteiro') {
          <div class="progresso">
            <div class="trilho"><div class="preenchimento" [style.width.%]="curso().percentual ?? 0"></div></div>
          </div>
        }
        <div class="linha">
          <a class="botao botao-acao" [routerLink]="['/curso', curso().id]">{{ curso().inscrito ? 'Abrir curso' : 'Ver curso' }}</a>
          <span class="meta">{{ meta() }}</span>
        </div>
      </div>
    </article>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .cartao-curso { display: flex; flex-direction: column; height: 100%; padding: var(--esp-4); }
    .capa { width: 100%; aspect-ratio: 16 / 9; margin-bottom: var(--esp-3); object-fit: cover; border-radius: var(--raio-md); }
    .capa-neutra {
      display: grid;
      place-items: center;
      background:
        radial-gradient(circle at 20% 20%, color-mix(in srgb, var(--cor-superficie) 70%, transparent), transparent 45%),
        linear-gradient(135deg, var(--cor-superficie-3), var(--cor-acao-fundo));
    }
    /* Em preparo: a capa respira devagar até o curso ficar pronto. */
    .capa-neutra.em-preparo { animation: pulsar 2.4s ease-in-out infinite; }
    .capa-neutra span { font-size: 2.5rem; font-weight: var(--peso-forte); color: color-mix(in srgb, var(--cor-acao-texto) 45%, transparent); }
    h2 {
      margin-top: var(--esp-1);
      font-size: var(--texto-lg);
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .descricao {
      margin-top: var(--esp-2);
      font-size: var(--texto-sm);
      color: var(--cor-texto-2);
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .rodape { display: grid; gap: var(--esp-3); margin-top: auto; padding-top: var(--esp-4); }
    .trilho { height: 6px; overflow: hidden; border-radius: var(--raio-total); background: var(--cor-superficie-3); }
    .preenchimento { height: 100%; border-radius: inherit; background: var(--cor-acao); transition: width 1400ms ease-out; }
    .linha { display: flex; align-items: center; justify-content: space-between; gap: var(--esp-3); }
    .meta { font-size: var(--texto-xs); color: var(--cor-texto-fraco); }
  `,
})
export class CartaoCurso {
  readonly curso = input.required<CursoResumo>();
  readonly origem = computed(() => rotuloOrigem(this.curso()));
  readonly emPreparo = computed(() => this.curso().status === 'gerando_roteiro');

  readonly meta = computed(() => {
    const c = this.curso();
    if (c.status === 'gerando_roteiro') return 'Em preparo';
    if (c.concluido) return 'Concluído';
    const partes = [`${c.totalAulas} aulas`, formatarDuracao(c.minutosEstimados)];
    if (c.inscrito && c.percentual) partes.unshift(`${c.percentual}%`);
    return partes.join(' • ');
  });
}
