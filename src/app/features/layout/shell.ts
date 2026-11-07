import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { CursosApi } from '../../core/api/cursos.api';
import { CursoResumo } from '../../core/api/modelos';
import { SessaoService } from '../../core/auth/sessao.service';
import { TemaService } from '../../core/tema/tema.service';
import { BarraProgresso } from '../../shared/ui/barra-progresso';

/** Layout das telas logadas: conteúdo + aba lateral "Cursos" parcialmente oculta. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, BarraProgresso],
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

  constructor() {
    // Fecha a aba ao navegar.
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

  async sair(): Promise<void> {
    await this.sessao.sair();
    await this.router.navigate(['/entrar']);
  }
}
