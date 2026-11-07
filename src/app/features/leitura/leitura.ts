import { Component, DestroyRef, HostListener, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { Blocos } from '../../shared/blocos/blocos';
import { LeitorVoz, textoNarracao } from '../../shared/blocos/narracao';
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
  protected readonly voz = inject(LeitorVoz);
  private ocultarControles: ReturnType<typeof setTimeout> | undefined;

  readonly id = input.required<string>();
  readonly aulaId = input.required<string>();

  readonly estado = new EstadoAula(inject(CursosApi));
  readonly controlesVisiveis = signal(true);
  readonly velocidade = signal(1);

  constructor() {
    effect(() => {
      this.voz.parar();
      void this.estado.carregar(this.aulaId());
      window.scrollTo({ top: 0 });
    });
    this.mostrarControles();
    inject(DestroyRef).onDestroy(() => {
      this.estado.destruir();
      this.voz.parar();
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
    if (this.voz.falando()) this.voz.parar();
    else if (aula?.conteudo) this.voz.ler([aula.titulo, ...textoNarracao(aula.conteudo.blocos)], this.velocidade());
  }

  alternarVelocidade(): void {
    const proxima = VELOCIDADES[(VELOCIDADES.indexOf(this.velocidade()) + 1) % VELOCIDADES.length];
    this.velocidade.set(proxima);
    if (this.voz.falando()) {
      this.voz.parar();
      this.ouvir();
    }
  }
}
