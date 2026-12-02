import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Acao, CursoResumo } from '../../core/api/modelos';
import { SessaoService } from '../../core/auth/sessao.service';
import { AcompanhamentoGeracaoService } from '../../core/geracao/acompanhamento.service';
import { rotaAcima } from '../../core/interacao/voltar-com-esc';
import { TemaService } from '../../core/tema/tema.service';

interface AcaoAba {
  rotulo: string;
  /** Ações destrutivas ou que geram custo pedem um segundo clique ("Confirmar?"). */
  confirmar: boolean;
  perigo?: boolean;
}

/** Ações de gerenciar oferecidas na aba (as demais ficam na página do curso). */
const ACOES_ABA: Partial<Record<Acao, AcaoAba>> = {
  publicar: { rotulo: 'Publicar', confirmar: true },
  despublicar: { rotulo: 'Tornar privado', confirmar: false },
  completar: { rotulo: 'Gerar todas as aulas', confirmar: true },
  desinscrever: { rotulo: 'Sair do curso', confirmar: true, perigo: true },
  arquivar: { rotulo: 'Excluir', confirmar: true, perigo: true },
};

/** Layout das telas logadas: conteúdo + aba "CURSOS" no canto superior direito (como no original). */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  protected readonly sessao = inject(SessaoService);
  protected readonly tema = inject(TemaService);
  private readonly api = inject(CursosApi);
  private readonly router = inject(Router);
  private readonly acompanhamento = inject(AcompanhamentoGeracaoService);
  private limparConfirmacao: ReturnType<typeof setTimeout> | undefined;

  readonly abaAberta = signal(false);
  readonly cursos = signal<CursoResumo[] | null>(null);
  readonly busca = signal('');
  readonly expandido = signal<string | null>(null);
  readonly confirmando = signal<string | null>(null);   // "cursoId:acao" aguardando o segundo clique
  readonly executando = signal<string | null>(null);
  readonly erro = signal<string | null>(null);
  readonly ACOES_ABA = ACOES_ABA;

  readonly cursosFiltrados = computed(() => {
    const termo = this.busca().trim().toLowerCase();
    const lista = this.cursos() ?? [];
    return termo ? lista.filter((c) => c.titulo.toLowerCase().includes(termo)) : lista;
  });

  constructor() {
    // Cursos em preparo (roteiro em segundo plano): avisa quando ficarem prontos, em qualquer tela.
    this.acompanhamento.iniciar();
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.abaAberta.set(false));
  }

  /**
   * Esc em camadas: sai do campo em foco → fecha o menu → sobe um nível de tela.
   * Escuta na window, depois dos handlers de document (modais, módulo aberto, modo leitura),
   * que chamam preventDefault quando já usaram o Esc.
   */
  @HostListener('window:keydown.escape', ['$event'])
  aoEsc(evento: Event): void {
    if (evento.defaultPrevented) return;
    const foco = document.activeElement;
    if (foco instanceof HTMLInputElement || foco instanceof HTMLTextAreaElement || foco instanceof HTMLSelectElement) {
      foco.blur();
      return;
    }
    if (this.abaAberta()) {
      this.abaAberta.set(false);
      return;
    }
    const destino = rotaAcima(this.router.url, this.sessao.rotaInicial());
    if (destino) void this.router.navigateByUrl(destino);
  }

  async alternarAba(): Promise<void> {
    this.abaAberta.update((aberta) => !aberta);
    this.confirmando.set(null);
    this.erro.set(null);
    if (this.abaAberta()) await this.recarregar();
  }

  alternarCurso(id: string): void {
    this.expandido.update((atual) => (atual === id ? null : id));
    this.confirmando.set(null);
  }

  acoesDe(curso: CursoResumo): Acao[] {
    return curso.acoes.filter((a) => a in ACOES_ABA);
  }

  /** Link de "Continuar": a última aula aberta, ou a página do curso. */
  destino(curso: CursoResumo): unknown[] {
    return curso.ultimaAulaId ? ['/curso', curso.id, 'aula', curso.ultimaAulaId] : ['/curso', curso.id];
  }

  async executar(curso: CursoResumo, acao: Acao): Promise<void> {
    const chave = `${curso.id}:${acao}`;
    if (ACOES_ABA[acao]?.confirmar && this.confirmando() !== chave) {
      this.confirmando.set(chave);
      clearTimeout(this.limparConfirmacao);
      this.limparConfirmacao = setTimeout(() => this.confirmando.set(null), 4000);
      return;
    }

    this.confirmando.set(null);
    this.executando.set(chave);
    this.erro.set(null);
    try {
      await this.api.executar(curso.id, acao);
      // Saiu do curso ou excluiu enquanto estava nele: volta para a biblioteca.
      if ((acao === 'arquivar' || acao === 'desinscrever') && this.router.url.startsWith(`/curso/${curso.id}`))
        await this.router.navigate(['/biblioteca']);
      await this.recarregar();
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    } finally {
      this.executando.set(null);
    }
  }

  async sair(): Promise<void> {
    this.acompanhamento.parar();
    await this.sessao.sair();
    await this.router.navigate(['/entrar']);
  }

  private async recarregar(): Promise<void> {
    try {
      this.cursos.set(await this.api.meus());
    } catch {
      this.cursos.set([]);
    }
  }
}
