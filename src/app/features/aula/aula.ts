import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Blocos } from '../../shared/blocos/blocos';
import { LeitorVoz, textoNarracao } from '../../shared/blocos/narracao';
import { BarraProgresso } from '../../shared/ui/barra-progresso';
import { EstadoAula } from './estado-aula';

@Component({
  selector: 'app-aula',
  imports: [RouterLink, Blocos, BarraProgresso],
  templateUrl: './aula.html',
  styleUrl: './aula.css',
})
export class AulaPagina {
  private readonly api = inject(CursosApi);
  private readonly router = inject(Router);
  protected readonly voz = inject(LeitorVoz);

  readonly id = input.required<string>();
  readonly aulaId = input.required<string>();

  readonly estado = new EstadoAula(this.api);
  readonly concluindo = signal(false);
  readonly erroAcao = signal<string | null>(null);
  readonly cursoConcluido = signal(false);

  constructor() {
    effect(() => {
      this.voz.parar();
      this.erroAcao.set(null);
      void this.estado.carregar(this.aulaId());
      window.scrollTo({ top: 0 });
    });
    inject(DestroyRef).onDestroy(() => {
      this.estado.destruir();
      this.voz.parar();
    });
  }

  ouvir(): void {
    const aula = this.estado.aula();
    if (this.voz.falando()) this.voz.parar();
    else if (aula?.conteudo) this.voz.ler([aula.titulo, ...textoNarracao(aula.conteudo.blocos)]);
  }

  async concluir(): Promise<void> {
    const aula = this.estado.aula();
    if (!aula) return;
    this.concluindo.set(true);
    this.erroAcao.set(null);
    try {
      const resultado = await this.api.concluirAula(aula.id);
      if (resultado.cursoConcluido) {
        this.cursoConcluido.set(true);
        this.estado.aula.set({ ...aula, concluida: true, percentual: resultado.percentual });
      } else if (resultado.proximaAulaId) {
        await this.router.navigate(['/curso', aula.cursoId, 'aula', resultado.proximaAulaId]);
      } else {
        await this.router.navigate(['/curso', aula.cursoId]);
      }
    } catch (e) {
      this.erroAcao.set(mensagensDeErro(e)[0]);
    } finally {
      this.concluindo.set(false);
    }
  }
}
