import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CursoResumo } from '../../core/api/modelos';
import { formatarDuracao } from '../../core/api/cursos.api';
import { BarraProgresso } from './barra-progresso';

@Component({
  selector: 'app-cartao-curso',
  imports: [RouterLink, BarraProgresso],
  template: `
    <a class="cartao-curso cartao" [routerLink]="['/curso', curso().id]">
      @if (curso().capaUrl) {
        <img class="capa" [src]="curso().capaUrl" alt="" loading="lazy" />
      } @else {
        <div class="capa vazia"></div>
      }
      <div class="topo">
        <span class="selo">{{ curso().genero }}</span>
        <span class="selo" [class.plataforma]="curso().origem === 'plataforma'">
          {{ curso().origem === 'plataforma' ? 'Plataforma' : 'Comunidade' }}
        </span>
      </div>
      <h3>{{ curso().titulo }}</h3>
      <p class="texto-suave descricao">{{ curso().descricao || 'Preparando o roteiro do curso…' }}</p>
      <div class="rodape">
        <span class="texto-suave">{{ rotulo() }}</span>
        @if (curso().inscrito && curso().percentual !== null) {
          <app-barra-progresso [valor]="curso().percentual ?? 0" />
        }
      </div>
    </a>
  `,
  styles: `
    .cartao-curso {
      display: flex;
      flex-direction: column;
      gap: var(--esp-3);
      height: 100%;
      padding: var(--esp-6);
      text-decoration: none;
      transition: transform var(--duracao-padrao) var(--curva-padrao), box-shadow var(--duracao-padrao) var(--curva-padrao);
    }
    .cartao-curso:hover { transform: translateY(-2px); box-shadow: var(--sombra-md); }
    .capa {
      width: calc(100% + 2 * var(--esp-6));
      margin: calc(-1 * var(--esp-6)) calc(-1 * var(--esp-6)) var(--esp-1);
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: var(--raio-lg) var(--raio-lg) 0 0;
    }
    .capa.vazia { background: linear-gradient(135deg, var(--cor-superficie-elevada), var(--cor-acao-suave)); }
    .topo { display: flex; gap: var(--esp-2); flex-wrap: wrap; }
    .selo {
      padding: 2px var(--esp-2);
      border-radius: var(--raio-total);
      background: var(--cor-fundo);
      color: var(--cor-texto-suave);
      font-size: var(--texto-xs);
    }
    .selo.plataforma { background: var(--cor-acao-suave); color: var(--cor-acao); }
    h3 { font-size: var(--texto-lg); line-height: 1.3; }
    .descricao {
      flex: 1;
      font-size: var(--texto-sm);
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .rodape { display: grid; gap: var(--esp-2); font-size: var(--texto-sm); }
  `,
})
export class CartaoCurso {
  readonly curso = input.required<CursoResumo>();

  readonly rotulo = computed(() => {
    const c = this.curso();
    if (c.status === 'gerando_roteiro') return 'Gerando roteiro…';
    if (c.concluido) return 'Concluído';
    const partes = [`${c.totalAulas} aulas`, formatarDuracao(c.minutosEstimados)];
    if (c.inscrito && c.percentual) partes.unshift(`${c.percentual}%`);
    return partes.join(' · ');
  });
}
