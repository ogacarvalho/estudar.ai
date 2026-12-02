import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type Tema = 'escuro' | 'claro';

export interface Perfil {
  id: string;
  email: string;
  nomeExibicao: string;
  nomeCertificado: string | null;
  plano: 'free' | 'assinante';
  papel: 'usuario' | 'admin';
  tema: Tema;
  podeGerar: boolean;
}

/** Estado da sessão do usuário. Fonte única de "quem está logado". */
@Injectable({ providedIn: 'root' })
export class SessaoService {
  private readonly http = inject(HttpClient);
  private carregamento: Promise<void> | null = null;

  readonly usuario = signal<Perfil | null>(null);
  readonly logado = computed(() => this.usuario() !== null);
  readonly podeGerar = computed(() => this.usuario()?.podeGerar ?? false);
  readonly ehAdmin = computed(() => this.usuario()?.papel === 'admin');

  /** Carrega a sessão uma única vez (cookie existente). Seguro chamar várias vezes. */
  carregar(): Promise<void> {
    this.carregamento ??= firstValueFrom(this.http.get<Perfil>('/api/contas/eu'))
      .then((perfil) => this.usuario.set(perfil))
      .catch(() => this.usuario.set(null));
    return this.carregamento;
  }

  async entrar(email: string, senha: string): Promise<Perfil> {
    const perfil = await firstValueFrom(this.http.post<Perfil>('/api/contas/login', { email, senha }));
    this.usuario.set(perfil);
    return perfil;
  }

  async cadastrar(nome: string, email: string, senha: string): Promise<Perfil> {
    const perfil = await firstValueFrom(this.http.post<Perfil>('/api/contas/cadastro', { nome, email, senha }));
    this.usuario.set(perfil);
    return perfil;
  }

  async sair(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/contas/logout', {}));
    } finally {
      this.encerrarLocalmente();
    }
  }

  async atualizarPerfil(dados: Partial<Pick<Perfil, 'nomeExibicao' | 'nomeCertificado' | 'tema'>>): Promise<void> {
    this.usuario.set(await firstValueFrom(this.http.put<Perfil>('/api/contas/eu', dados)));
  }

  /** Limpa a sessão no navegador (logout ou cookie expirado). */
  encerrarLocalmente(): void {
    this.usuario.set(null);
    this.carregamento = Promise.resolve();
  }

  /** Assinante começa em Gerar; free começa na Biblioteca. */
  rotaInicial(): string {
    return this.podeGerar() ? '/gerar' : '/biblioteca';
  }
}
