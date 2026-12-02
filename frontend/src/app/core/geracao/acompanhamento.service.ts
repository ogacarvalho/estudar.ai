import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CursosApi } from '../api/cursos.api';
import { NotificacaoService } from '../../shared/ui/notificacao';

const INTERVALO_MS = 6000;

/**
 * Acompanha, em segundo plano, os cursos do usuário cujo roteiro está sendo gerado (leva alguns minutos).
 * Quando um fica pronto (ou falha), avisa em qualquer tela e sinaliza para as listas se atualizarem.
 * Funciona depois de recarregar a página: ao entrar, procura cursos ainda em preparo.
 */
@Injectable({ providedIn: 'root' })
export class AcompanhamentoGeracaoService {
  private readonly api = inject(CursosApi);
  private readonly notificacao = inject(NotificacaoService);
  private readonly router = inject(Router);

  private readonly acompanhados = new Set<string>();
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private ativo = false;

  /** Incrementa quando algum curso acompanhado muda de estado: as listas observam para recarregar. */
  readonly mudancas = signal(0);

  /** Chamado ao entrar nas telas logadas: retoma o acompanhamento de cursos ainda em preparo. */
  iniciar(): void {
    if (this.ativo) return;
    this.ativo = true;
    void this.verificar();
  }

  parar(): void {
    this.ativo = false;
    this.acompanhados.clear();
    clearTimeout(this.temporizador);
  }

  /** Curso recém-criado: passa a ser acompanhado. */
  acompanhar(cursoId: string): void {
    this.acompanhados.add(cursoId);
    this.ativo = true;
    this.agendar();
  }

  private agendar(): void {
    clearTimeout(this.temporizador);
    if (this.ativo && this.acompanhados.size > 0) this.temporizador = setTimeout(() => this.verificar(), INTERVALO_MS);
  }

  private async verificar(): Promise<void> {
    let lista;
    try {
      lista = await this.api.meus();
    } catch {
      return this.agendar();   // falha de rede: tenta de novo no próximo ciclo
    }

    for (const curso of lista) if (curso.status === 'gerando_roteiro') this.acompanhados.add(curso.id);

    let mudou = false;
    for (const id of [...this.acompanhados]) {
      const curso = lista.find((c) => c.id === id);
      if (curso?.status === 'gerando_roteiro') continue;
      this.acompanhados.delete(id);
      mudou = true;
      if (!curso || this.router.url.startsWith(`/curso/${id}`)) continue;   // a própria página já mostra o resultado
      if (curso.status === 'falhou') {
        this.notificacao.mostrar(`Não foi possível gerar “${curso.titulo}”. Tente criar de novo.`, { tipo: 'erro', duracaoMs: 7000 });
      } else {
        this.notificacao.mostrar(`Seu curso “${curso.titulo}” está pronto.`, { acao: { rotulo: 'Abrir curso', link: ['/curso', id] } });
      }
    }
    if (mudou) this.mudancas.update((n) => n + 1);
    this.agendar();
  }
}
