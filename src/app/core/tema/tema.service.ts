import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { SessaoService, Tema } from '../auth/sessao.service';

const CHAVE_TEMA = 'courseai.tema';
const CHAVE_FUNDO = 'courseai.fundo';

/**
 * Aparência: tema (claro/escuro) e padrão de fundo ("Tema de fundo" do original).
 * O tema segue o perfil quando há sessão e é espelhado no localStorage para o index.html
 * aplicá-lo antes do Angular carregar. O padrão de fundo é preferência local do navegador.
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly sessao = inject(SessaoService);

  readonly atual = signal<Tema>(this.ler(CHAVE_TEMA) === 'escuro' ? 'escuro' : 'claro');
  readonly fundoAtivo = signal(this.ler(CHAVE_FUNDO) !== '0');

  /** O padrão de fundo só aparece no tema claro (no escuro ele apagaria o contraste). */
  readonly fundoVisivel = computed(() => this.fundoAtivo() && this.atual() === 'claro');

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

    effect(() => this.gravar(CHAVE_FUNDO, this.fundoAtivo() ? '1' : '0'));
  }

  async alternarTema(): Promise<void> {
    const novo: Tema = this.atual() === 'escuro' ? 'claro' : 'escuro';
    this.atual.set(novo);
    if (this.sessao.logado()) await this.sessao.atualizarPerfil({ tema: novo });
  }

  alternarFundo(): void {
    this.fundoAtivo.update((ativo) => !ativo);
  }

  private ler(chave: string): string | null {
    try { return localStorage.getItem(chave); } catch { return null; }
  }

  private gravar(chave: string, valor: string): void {
    try { localStorage.setItem(chave, valor); } catch { /* modo privado */ }
  }
}
