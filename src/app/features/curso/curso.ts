import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CursosApi, formatarDuracao } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Acao, CursoDetalhe } from '../../core/api/modelos';
import { BarraProgresso } from '../../shared/ui/barra-progresso';
import { Modal } from '../../shared/ui/modal';

interface ConfigAcao {
  rotulo: string;
  confirmacao?: { titulo: string; texto: string; botao: string };
}

const ACOES: Record<Acao, ConfigAcao> = {
  inscrever: { rotulo: 'Inscrever-se' },
  desinscrever: {
    rotulo: 'Sair do curso',
    confirmacao: { titulo: 'Sair do curso?', texto: 'Seu progresso fica salvo caso você volte.', botao: 'Sair do curso' },
  },
  publicar: {
    rotulo: 'Publicar na comunidade',
    confirmacao: {
      titulo: 'Publicar na comunidade?',
      texto: 'Todas as aulas serão geradas agora. O curso aparece na comunidade assim que estiver completo.',
      botao: 'Publicar',
    },
  },
  despublicar: { rotulo: 'Tornar privado' },
  completar: { rotulo: 'Gerar todas as aulas' },
  arquivar: {
    rotulo: 'Excluir curso',
    confirmacao: { titulo: 'Excluir este curso?', texto: 'Ele deixará de aparecer para todos.', botao: 'Excluir' },
  },
};

const STATUS_EM_ANDAMENTO = new Set(['gerando_roteiro', 'completando']);

@Component({
  selector: 'app-curso',
  imports: [RouterLink, BarraProgresso, Modal],
  templateUrl: './curso.html',
  styleUrl: './curso.css',
})
export class Curso {
  private readonly api = inject(CursosApi);
  private readonly router = inject(Router);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  /** Vem da rota (/curso/:id) via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly curso = signal<CursoDetalhe | null>(null);
  readonly erro = signal<string | null>(null);
  readonly ocupado = signal(false);
  readonly menuAberto = signal(false);
  readonly confirmando = signal<Acao | null>(null);
  readonly ACOES = ACOES;

  readonly acoesMenu = computed(() => (this.curso()?.acoes ?? []).filter((a) => a !== 'inscrever'));
  readonly percentual = computed(() => this.curso()?.inscricao?.percentual ?? 0);
  readonly duracao = computed(() => formatarDuracao(this.curso()?.minutosEstimados ?? 0));

  /** Aula para "Começar"/"Continuar": a última aberta, ou a primeira não concluída de um módulo liberado. */
  readonly proximaAula = computed(() => {
    const c = this.curso();
    if (!c) return null;
    const liberadas = c.modulos.filter((m) => m.liberado).flatMap((m) => m.aulas);
    const ultima = liberadas.find((a) => a.id === c.inscricao?.ultimaAulaId && !a.concluida);
    return ultima ?? liberadas.find((a) => !a.concluida) ?? c.modulos[0]?.aulas[0] ?? null;
  });

  constructor() {
    effect(() => void this.carregar(this.id()));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  async carregar(id: string): Promise<void> {
    clearTimeout(this.temporizador);
    try {
      const curso = await this.api.obter(id);
      this.curso.set(curso);
      this.erro.set(null);
      // Enquanto a IA trabalha, atualiza a tela sozinho.
      if (STATUS_EM_ANDAMENTO.has(curso.status)) this.temporizador = setTimeout(() => this.carregar(id), 2500);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  pedirAcao(acao: Acao): void {
    this.menuAberto.set(false);
    if (ACOES[acao].confirmacao) this.confirmando.set(acao);
    else void this.executar(acao);
  }

  async executar(acao: Acao): Promise<void> {
    const curso = this.curso();
    if (!curso) return;
    this.confirmando.set(null);
    this.ocupado.set(true);
    try {
      await this.api.executar(curso.id, acao);
      if (acao === 'arquivar' || acao === 'desinscrever') await this.router.navigate(['/biblioteca']);
      else await this.carregar(curso.id);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    } finally {
      this.ocupado.set(false);
    }
  }
}
