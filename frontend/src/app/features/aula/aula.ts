import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { CursoDetalhe } from '../../core/api/modelos';
import { Blocos } from '../../shared/blocos/blocos';
import { PlayerAula } from '../../shared/blocos/player-aula';
import { FerramentasEstudo } from '../../shared/estudo/ferramentas-estudo';
import { NotificacaoService } from '../../shared/ui/notificacao';
import { Icone } from '../../shared/ui/icone';
import { EstadoAula } from './estado-aula';

@Component({
  selector: 'app-aula',
  imports: [RouterLink, Blocos, FerramentasEstudo, Icone],
  templateUrl: './aula.html',
  styleUrl: './aula.css',
})
export class AulaPagina {
  private readonly api = inject(CursosApi);
  private readonly router = inject(Router);
  protected readonly player = inject(PlayerAula);
  private readonly notificacao = inject(NotificacaoService);

  readonly id = input.required<string>();
  readonly aulaId = input.required<string>();

  readonly estado = new EstadoAula(this.api);
  readonly concluindo = signal(false);
  readonly erroAcao = signal<string | null>(null);
  readonly cursoConcluido = signal(false);

  /** Área dos blocos (onde a seleção vira marca-texto, nota ou pergunta) e as ferramentas de estudo. */
  readonly leitor = viewChild<ElementRef<HTMLElement>>('leitor');
  readonly ferramentas = viewChild(FerramentasEstudo);
  readonly professorAberto = computed(() => {
    const painel = this.ferramentas()?.painel;
    return !!painel && painel.valor() !== null && !painel.fechando();
  });

  /** Cabeçalho sempre começa recolhido; abrir vale só enquanto a pessoa está na aula. */
  readonly cabecalhoAberto = signal(false);
  /** Estrutura do curso, para "Aula x de y" e a lista de aulas do módulo. */
  readonly curso = signal<CursoDetalhe | null>(null);

  readonly posicao = computed(() => {
    const curso = this.curso();
    if (!curso) return null;
    const todas = curso.modulos.flatMap((m) => m.aulas);
    const indice = todas.findIndex((a) => a.id === this.aulaId());
    return indice < 0 ? null : { atual: indice + 1, total: todas.length };
  });

  /**
   * Botão do rodapé: "Continuar" no meio do módulo; "Concluir módulo" na última aula de um módulo; "Concluir curso"
   * na última aula do curso. Aula já concluída só navega.
   */
  readonly rotuloAvancar = computed(() => {
    const aula = this.estado.aula();
    if (!aula) return '';
    if (aula.concluida) return aula.proxima ? 'Próxima aula →' : 'Voltar ao curso';
    if (!aula.proxima) return 'Concluir curso';
    const modulo = this.moduloAtual();
    return modulo && modulo.aulas[modulo.aulas.length - 1]?.id === aula.id ? 'Concluir módulo' : 'Continuar';
  });

  readonly moduloAtual = computed(() =>
    this.curso()?.modulos.find((m) => m.aulas.some((a) => a.id === this.aulaId())) ?? null);

  constructor() {
    effect(() => {
      this.player.parar();
      this.erroAcao.set(null);
      this.cursoConcluido.set(false);
      void this.estado.carregar(this.aulaId());
      window.scrollTo({ top: 0 });
    });
    // A estrutura do curso só precisa ser buscada de novo quando muda o curso (ou o progresso, ao concluir).
    effect(() => void this.carregarCurso(this.id()));
    inject(DestroyRef).onDestroy(() => {
      this.estado.destruir();
      this.player.parar();
    });
  }

  alternarCabecalho(): void {
    this.cabecalhoAberto.update((aberto) => !aberto);
  }

  /** O modo leitura abre em tela cheia: pedida já no clique, que é quando o navegador permite. */
  entrarEmTelaCheia(): void {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  ouvir(): void {
    const aula = this.estado.aula();
    if (aula) this.player.alternar(aula);
  }

  /** Aula ainda não concluída: conclui e avança. Já concluída: só avança. */
  async avancar(): Promise<void> {
    const aula = this.estado.aula();
    if (!aula) return;
    if (aula.concluida) {
      await this.router.navigate(aula.proxima ? ['/curso', aula.cursoId, 'aula', aula.proxima.id] : ['/curso', aula.cursoId]);
      return;
    }

    this.concluindo.set(true);
    this.erroAcao.set(null);
    try {
      const resultado = await this.api.concluirAula(aula.id);
      void this.carregarCurso(aula.cursoId);
      if (resultado.cursoConcluido) {
        // O bloco "Parabéns" já anuncia a conclusão: uma notificação por cima dele só atrapalharia a leitura.
        this.cursoConcluido.set(true);
        this.estado.aula.set({ ...aula, concluida: true, percentual: resultado.percentual });
        setTimeout(() => document.querySelector('.parabens')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
      } else {
        this.notificacao.mostrar(`Aula concluída • ${resultado.percentual}% do curso`);
        await this.router.navigate(resultado.proximaAulaId
          ? ['/curso', aula.cursoId, 'aula', resultado.proximaAulaId]
          : ['/curso', aula.cursoId]);
      }
    } catch (e) {
      this.erroAcao.set(mensagensDeErro(e)[0]);
    } finally {
      this.concluindo.set(false);
    }
  }

  private async carregarCurso(cursoId: string): Promise<void> {
    try {
      this.curso.set(await this.api.obter(cursoId));
    } catch {
      this.curso.set(null);   // a aula funciona sem a estrutura; só perde a lista e o "x de y"
    }
  }
}
