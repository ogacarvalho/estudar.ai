import { signal } from '@angular/core';

/** Duração do fade de saída (igual a --duracao-padrao). */
export const DURACAO_SAIDA = 300;

/**
 * Algo que aparece e some com fade (menu, popover, painel). Ao fechar, fica alguns instantes em "fechando"
 * para a animação de saída rodar antes de sair do DOM: nada aparece ou some seco.
 */
export class Visivel<T> {
  readonly valor = signal<T | null>(null);
  readonly fechando = signal(false);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  get aberto(): boolean {
    return this.valor() !== null && !this.fechando();
  }

  abrir(valor: T): void {
    clearTimeout(this.temporizador);
    this.fechando.set(false);
    this.valor.set(valor);
  }

  fechar(): void {
    if (this.valor() === null || this.fechando()) return;
    this.fechando.set(true);
    this.temporizador = setTimeout(() => {
      this.valor.set(null);
      this.fechando.set(false);
    }, DURACAO_SAIDA);
  }
}
