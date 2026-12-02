import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { SessaoService, Tema } from '../auth/sessao.service';

const CHAVE_TEMA = 'courseai.tema';

/**
 * Aparência: tema (claro/escuro). O tema segue o perfil quando há sessão e é espelhado no localStorage
 * para o index.html aplicá-lo antes do Angular carregar. O padrão de fundo faz parte do tema claro.
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly sessao = inject(SessaoService);

  readonly atual = signal<Tema>(this.ler(CHAVE_TEMA) === 'escuro' ? 'escuro' : 'claro');

  /** O padrão de fundo só aparece no tema claro (no escuro ele apagaria o contraste). */
  readonly fundoVisivel = computed(() => this.atual() === 'claro');

  constructor() {
    // Adota o tema do perfil só quando a sessão muda de usuário (login/carregamento).
    // Depois disso o tema local manda: respostas atrasadas do servidor não podem desfazer uma troca recente.
    let usuarioAplicado: string | null = null;
    effect(() => {
      const usuario = this.sessao.usuario();
      if (usuario && usuario.id !== usuarioAplicado) {
        usuarioAplicado = usuario.id;
        this.atual.set(usuario.tema);
      }
      if (!usuario) usuarioAplicado = null;
    });

    effect(() => {
      const tema = this.atual();
      document.documentElement.dataset['tema'] = tema;
      this.gravar(CHAVE_TEMA, tema);
    });

    try { localStorage.removeItem('courseai.fundo'); } catch { /* preferência antiga, não existe mais */ }
  }

  async alternarTema(): Promise<void> {
    const novo: Tema = this.atual() === 'escuro' ? 'claro' : 'escuro';
    this.atual.set(novo);
    if (this.sessao.logado()) await this.sessao.atualizarPerfil({ tema: novo });
  }

  private ler(chave: string): string | null {
    try { return localStorage.getItem(chave); } catch { return null; }
  }

  private gravar(chave: string, valor: string): void {
    try { localStorage.setItem(chave, valor); } catch { /* modo privado */ }
  }
}
