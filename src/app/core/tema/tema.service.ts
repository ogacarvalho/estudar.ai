import { Injectable, effect, inject, signal } from '@angular/core';
import { SessaoService, Tema } from '../auth/sessao.service';

const CHAVE = 'courseai.tema';

/**
 * Tema claro/escuro. Aplica em <html data-tema="...">.
 * Logado: segue (e salva) a preferência do perfil. Sempre espelha no localStorage
 * para o index.html aplicar o tema certo antes do Angular carregar.
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly sessao = inject(SessaoService);
  readonly atual = signal<Tema>(this.lerLocal());

  constructor() {
    // Quando a sessão carrega, adota o tema do perfil.
    effect(() => {
      const tema = this.sessao.usuario()?.tema;
      if (tema) this.atual.set(tema);
    });

    effect(() => {
      const tema = this.atual();
      document.documentElement.dataset['tema'] = tema;
      try { localStorage.setItem(CHAVE, tema); } catch { /* modo privado */ }
    });
  }

  async alternar(): Promise<void> {
    const novo: Tema = this.atual() === 'escuro' ? 'claro' : 'escuro';
    this.atual.set(novo);
    if (this.sessao.logado()) {
      await this.sessao.atualizarPerfil({ tema: novo });
    }
  }

  private lerLocal(): Tema {
    try { return localStorage.getItem(CHAVE) === 'claro' ? 'claro' : 'escuro'; } catch { return 'escuro'; }
  }
}
