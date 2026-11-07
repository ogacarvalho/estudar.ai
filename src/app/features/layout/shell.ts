import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { CursosApi } from '../../core/api/cursos.api';
import { CursoResumo } from '../../core/api/modelos';
import { SessaoService } from '../../core/auth/sessao.service';
import { TemaService } from '../../core/tema/tema.service';

/** Layout das telas logadas: conteúdo + aba "CURSOS" no canto superior direito (como no original). */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  protected readonly sessao = inject(SessaoService);
  protected readonly tema = inject(TemaService);
  private readonly api = inject(CursosApi);
  private readonly router = inject(Router);

  readonly abaAberta = signal(false);
  readonly cursos = signal<CursoResumo[] | null>(null);
  readonly busca = signal('');
  readonly expandido = signal<string | null>(null);

  readonly cursosFiltrados = computed(() => {
    const termo = this.busca().trim().toLowerCase();
    const lista = this.cursos() ?? [];
    return termo ? lista.filter((c) => c.titulo.toLowerCase().includes(termo)) : lista;
  });

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.abaAberta.set(false));
  }

  async alternarAba(): Promise<void> {
    this.abaAberta.update((aberta) => !aberta);
    if (this.abaAberta()) {
      try {
        this.cursos.set(await this.api.meus());
      } catch {
        this.cursos.set([]);
      }
    }
  }

  alternarCurso(id: string): void {
    this.expandido.update((atual) => (atual === id ? null : id));
  }

  async sair(): Promise<void> {
    await this.sessao.sair();
    await this.router.navigate(['/entrar']);
  }
}
