import { signal } from '@angular/core';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Aula } from '../../core/api/modelos';

/**
 * Carrega uma aula e, se ela ainda estiver sendo escrita pela IA, consulta de novo até ficar pronta.
 * Usado pela tela da aula e pelo modo leitura.
 */
export class EstadoAula {
  readonly aula = signal<Aula | null>(null);
  readonly erro = signal<string | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private idAtual = '';

  constructor(private readonly api: CursosApi) {}

  /** Pede a geração de novo depois de uma falha. */
  tentarDeNovo(): Promise<void> {
    return this.carregar(this.idAtual, true);
  }

  async carregar(id: string, tentarDeNovo = false): Promise<void> {
    if (id !== this.idAtual) {
      this.idAtual = id;
      this.aula.set(null);
      this.erro.set(null);
    }
    clearTimeout(this.temporizador);

    try {
      const aula = await this.api.aula(id, tentarDeNovo);
      if (id !== this.idAtual) return;   // o usuário já mudou de aula
      this.aula.set(aula);
      if (aula.status === 'gerando') this.temporizador = setTimeout(() => this.carregar(id), 2000);
      // Imagens chegam depois do texto: atualiza em silêncio até todas estarem prontas.
      else if (aula.imagensPendentes) this.temporizador = setTimeout(() => this.carregar(id), 4000);
    } catch (e) {
      if (id === this.idAtual) this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  destruir(): void {
    clearTimeout(this.temporizador);
  }
}
