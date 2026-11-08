import { Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { LimiteMensal } from '../../core/api/modelos';
import { AcompanhamentoGeracaoService } from '../../core/geracao/acompanhamento.service';
import { NotificacaoService } from '../../shared/ui/notificacao';
import { Modal } from '../../shared/ui/modal';

interface CursoSugerido {
  id: string;
  titulo: string;
  descricao: string;
}

/** Ideias para quem não sabe por onde começar (um clique preenche o campo). */
const SUGESTOES = ['Excel para o trabalho', 'Pão caseiro de fermentação natural', 'Inglês para viagens', 'Gestão financeira para MEI'];

/** Página inicial do assinante: cartão "Criar curso" com a pílula "Gerar" (visual do original). */
@Component({
  selector: 'app-gerar',
  imports: [FormsModule, RouterLink, Modal],
  templateUrl: './gerar.html',
  styleUrl: './gerar.css',
})
export class Gerar implements OnInit {
  private readonly api = inject(CursosApi);
  private readonly router = inject(Router);
  private readonly acompanhamento = inject(AcompanhamentoGeracaoService);
  private readonly notificacao = inject(NotificacaoService);
  private progresso: ReturnType<typeof setInterval> | undefined;

  readonly pedido = signal('');
  readonly preparando = signal(false);
  readonly saindo = signal(false);
  readonly percentual = signal(0);
  readonly erro = signal<string | null>(null);
  readonly similares = signal<CursoSugerido[] | null>(null);
  readonly limite = signal<LimiteMensal | null>(null);
  readonly sugestoes = SUGESTOES;

  /** ?tema=... vindo da busca da biblioteca ("Criar curso sobre isso"). */
  readonly tema = input<string>();

  ngOnInit(): void {
    const tema = this.tema()?.trim();
    if (tema) this.pedido.set(tema);
    this.api.limite().then((l) => this.limite.set(l)).catch(() => undefined);
  }

  usarSugestao(texto: string): void {
    this.pedido.set(texto);
    this.erro.set(null);
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.progresso));
  }

  async gerar(): Promise<void> {
    const pedido = this.pedido().trim();
    if (pedido.length < 5 || this.preparando()) return;

    this.erro.set(null);
    this.iniciarProgresso();
    try {
      const resultado = await this.api.criar(pedido);
      if (resultado.resultado === 'similares') {
        this.pararProgresso();
        this.similares.set(resultado.cursos);
        return;
      }
      // O roteiro leva alguns minutos e roda em segundo plano: o usuário vai para a biblioteca
      // (o curso aparece lá "em preparo") e é avisado quando ficar pronto, em qualquer tela.
      this.acompanhamento.acompanhar(resultado.cursoId);
      this.percentual.set(100);
      this.saindo.set(true);
      await new Promise((resolve) => setTimeout(resolve, 320));
      await this.router.navigate(['/biblioteca']);
      this.notificacao.mostrar('Estamos preparando seu curso. Avisaremos quando estiver pronto.', { tipo: 'info', duracaoMs: 5500 });
    } catch (e) {
      this.pararProgresso();
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  async inscrever(cursoId: string): Promise<void> {
    try {
      await this.api.executar(cursoId, 'inscrever');
    } catch {
      // Já inscrito ou indisponível: a página do curso mostra o estado certo.
    }
    await this.router.navigate(['/curso', cursoId]);
  }

  /** A triagem leva alguns segundos: a barra avança devagar até 90% enquanto espera a resposta. */
  private iniciarProgresso(): void {
    this.preparando.set(true);
    this.percentual.set(8);
    clearInterval(this.progresso);
    this.progresso = setInterval(() => this.percentual.update((p) => Math.min(90, p + Math.max(1, (90 - p) * 0.08))), 300);
  }

  private pararProgresso(): void {
    clearInterval(this.progresso);
    this.preparando.set(false);
    this.percentual.set(0);
  }
}
