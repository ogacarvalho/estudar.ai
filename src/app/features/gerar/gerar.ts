import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Modal } from '../../shared/ui/modal';

interface CursoSugerido {
  id: string;
  titulo: string;
  descricao: string;
}

/** Página inicial do assinante: um único campo central, estilo buscador. */
@Component({
  selector: 'app-gerar',
  imports: [FormsModule, RouterLink, Modal],
  templateUrl: './gerar.html',
  styleUrl: './gerar.css',
})
export class Gerar {
  private readonly api = inject(CursosApi);
  private readonly router = inject(Router);

  readonly pedido = signal('');
  readonly enviando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly similares = signal<CursoSugerido[] | null>(null);

  async gerar(): Promise<void> {
    const pedido = this.pedido().trim();
    if (!pedido || this.enviando()) return;

    this.enviando.set(true);
    this.erro.set(null);
    try {
      const resultado = await this.api.criar(pedido);
      if (resultado.resultado === 'similares') this.similares.set(resultado.cursos);
      else await this.router.navigate(['/curso', resultado.cursoId]);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    } finally {
      this.enviando.set(false);
    }
  }

  async inscrever(cursoId: string): Promise<void> {
    try {
      await this.api.executar(cursoId, 'inscrever');
    } catch {
      // Já inscrito ou curso indisponível: a página do curso mostra o estado certo.
    }
    await this.router.navigate(['/curso', cursoId]);
  }
}
