import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CursosApi, pluralCursos } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { CursoResumo } from '../../core/api/modelos';
import { SessaoService } from '../../core/auth/sessao.service';
import { CartaoCurso } from '../../shared/ui/cartao-curso';

type Secao = 'meus' | 'comunidade';

/** Biblioteca: cursos em que o usuário está inscrito e cursos públicos da comunidade. */
@Component({
  selector: 'app-biblioteca',
  imports: [RouterLink, FormsModule, CartaoCurso],
  templateUrl: './biblioteca.html',
  styleUrl: './biblioteca.css',
})
export class Biblioteca {
  private readonly api = inject(CursosApi);
  protected readonly sessao = inject(SessaoService);
  private buscaPendente: ReturnType<typeof setTimeout> | undefined;

  readonly secao = signal<Secao>('meus');
  readonly cursos = signal<CursoResumo[] | null>(null);
  readonly busca = signal('');
  readonly erro = signal<string | null>(null);
  readonly pluralCursos = pluralCursos;
  /** Na primeira visita sem cursos, abre direto na Comunidade (em vez de uma lista vazia). */
  private primeiraCarga = true;

  constructor() {
    effect(() => void this.carregar(this.secao()));
  }

  async carregar(secao: Secao): Promise<void> {
    this.cursos.set(null);
    this.erro.set(null);
    try {
      const lista = secao === 'meus' ? await this.api.meus() : await this.api.comunidade(this.busca());
      if (this.primeiraCarga && secao === 'meus' && lista.length === 0) {
        this.primeiraCarga = false;
        this.secao.set('comunidade');
        return;
      }
      this.primeiraCarga = false;
      this.cursos.set(lista);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  /** Busca com pequeno atraso para não consultar a cada tecla. */
  buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.buscaPendente);
    this.buscaPendente = setTimeout(() => this.carregar('comunidade'), 300);
  }
}
