import { Component, DestroyRef, HostListener, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { Blocos } from '../../shared/blocos/blocos';
import { PlayerAula } from '../../shared/blocos/player-aula';
import { EstadoAula } from '../aula/estado-aula';

const VELOCIDADES = [0.8, 1, 1.25, 1.5];

/** Modo leitura: tela cheia, sem distrações, texto grande. Controles somem quando o usuário para de mexer. */
@Component({
  selector: 'app-leitura',
  imports: [RouterLink, Blocos],
  templateUrl: './leitura.html',
  styleUrl: './leitura.css',
})
export class Leitura {
  private readonly router = inject(Router);
  protected readonly player = inject(PlayerAula);
  private ocultarControles: ReturnType<typeof setTimeout> | undefined;

  readonly id = input.required<string>();
  readonly aulaId = input.required<string>();

  readonly estado = new EstadoAula(inject(CursosApi));
  readonly controlesVisiveis = signal(true);

  constructor() {
    effect(() => {
      this.player.parar();
      void this.estado.carregar(this.aulaId());
      window.scrollTo({ top: 0 });
    });
    this.mostrarControles();
    inject(DestroyRef).onDestroy(() => {
      this.estado.destruir();
      this.player.parar();
      clearTimeout(this.ocultarControles);
    });
  }

  @HostListener('document:mousemove')
  @HostListener('document:touchstart')
  @HostListener('document:keydown')
  mostrarControles(): void {
    this.controlesVisiveis.set(true);
    clearTimeout(this.ocultarControles);
    this.ocultarControles = setTimeout(() => this.controlesVisiveis.set(false), 3000);
  }

  @HostListener('document:keydown.escape')
  sair(): void {
    void this.router.navigate(['/curso', this.id(), 'aula', this.aulaId()]);
  }

  ouvir(): void {
    const aula = this.estado.aula();
    if (aula) this.player.alternar(aula);
  }

  alternarVelocidade(): void {
    const atual = this.player.velocidade();
    this.player.definirVelocidade(VELOCIDADES[(VELOCIDADES.indexOf(atual) + 1) % VELOCIDADES.length]);
  }
}
