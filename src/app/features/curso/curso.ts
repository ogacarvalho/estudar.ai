import { Component, DestroyRef, ElementRef, HostListener, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CursosApi, formatarDuracao, rotuloOrigem } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Acao, BlocoModelo, CursoDetalhe, Derivados, EstadoCertificado, ItemKit } from '../../core/api/modelos';
import { baixarModelo } from '../../shared/blocos/interativos';
import { Diagrama } from '../../shared/blocos/renderizadores';
import { mapaMermaid } from './mapa-curso';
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
  regerar_roteiro: {
    rotulo: 'Re-gerar roteiro',
    confirmacao: {
      titulo: 'Re-gerar o roteiro?',
      texto: 'Módulos, aulas e progresso serão refeitos do zero. PDF e audiolivro atuais deixam de valer.',
      botao: 'Re-gerar roteiro',
    },
  },
  regerar_conteudo: {
    rotulo: 'Re-gerar conteúdo das aulas',
    confirmacao: {
      titulo: 'Re-gerar o conteúdo?',
      texto: 'A estrutura e o progresso continuam; o texto de todas as aulas será escrito de novo.',
      botao: 'Re-gerar conteúdo',
    },
  },
  baixar_pdf: { rotulo: 'PDF do curso' },
  baixar_audiolivro: { rotulo: 'Audiolivro' },
  inspecionar: { rotulo: 'Inspecionar' },
};

/** Ações que aparecem no menu "Gerenciar" (as demais têm botões próprios). */
const ACOES_MENU = new Set<Acao>([
  'desinscrever', 'publicar', 'despublicar', 'completar', 'arquivar', 'regerar_roteiro', 'regerar_conteudo', 'inspecionar',
]);

/** Mesma duração do esmaecer de saída (--duracao-rapida). */
const DURACAO_FECHAR_MENU = 200;

const STATUS_EM_ANDAMENTO = new Set(['gerando_roteiro', 'completando']);

@Component({
  selector: 'app-curso',
  imports: [RouterLink, FormsModule, NgTemplateOutlet, Modal, Diagrama],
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
  /** O menu continua na tela enquanto esmaece ao fechar (nada some de uma vez). */
  readonly menuFechando = signal(false);
  private readonly ancoraMenu = viewChild<ElementRef<HTMLElement>>('ancoraMenu');
  private temporizadorMenu: ReturnType<typeof setTimeout> | undefined;
  readonly confirmando = signal<Acao | null>(null);
  readonly ACOES = ACOES;

  readonly derivados = signal<Derivados | null>(null);
  /** Kit do curso: modelos para baixar das aulas já escritas. */
  readonly kit = signal<ItemKit[]>([]);
  readonly mapaAberto = signal(false);
  readonly mapa = computed(() => {
    const c = this.curso();
    return c && c.modulos.length > 0 ? mapaMermaid(c.titulo, c.modulos) : null;
  });
  readonly certificado = signal<EstadoCertificado | null>(null);
  readonly pedindoNome = signal(false);
  readonly nomeCompleto = signal('');
  readonly erroCertificado = signal<string | null>(null);
  private temporizadorExtras: ReturnType<typeof setTimeout> | undefined;

  /** Módulo expandido: os demais elementos da página ficam desfocados (modo foco do original). */
  readonly moduloAberto = signal<string | null>(null);
  /** Percentual exibido: começa em 0 e anima até o valor real, como a barra do original. */
  readonly percentualAnimado = signal(0);
  private animacaoProgresso: ReturnType<typeof setTimeout> | undefined;

  readonly origem = computed(() => {
    const c = this.curso();
    return c ? rotuloOrigem(c) : '';
  });
  readonly concluido = computed(() => Boolean(this.curso()?.inscricao?.concluidaEm));

  readonly aulasConcluidas = computed(() =>
    (this.curso()?.modulos ?? []).reduce((total, m) => total + m.aulas.filter((a) => a.concluida).length, 0));

  readonly acoesMenu = computed(() => (this.curso()?.acoes ?? []).filter((a) => ACOES_MENU.has(a)));
  readonly podeBaixar = computed(() => this.curso()?.acoes.includes('baixar_pdf') ?? false);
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

  /** "2.3 Comandos de voo": onde o botão Começar/Continuar vai levar. */
  readonly rotuloProxima = computed(() => {
    const aula = this.proximaAula();
    const modulo = this.curso()?.modulos.find((m) => m.aulas.some((a) => a.id === aula?.id));
    return aula && modulo ? `${modulo.ordem}.${aula.ordem} ${aula.titulo}` : null;
  });

  concluidasNoModulo(modulo: { aulas: { concluida: boolean }[] }): number {
    return modulo.aulas.filter((a) => a.concluida).length;
  }

  constructor() {
    effect(() => void this.carregar(this.id()));
    effect(() => {
      const alvo = this.percentual();
      clearTimeout(this.animacaoProgresso);
      this.animacaoProgresso = setTimeout(() => this.percentualAnimado.set(alvo), 500);
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.temporizador);
      clearTimeout(this.temporizadorExtras);
      clearTimeout(this.animacaoProgresso);
      clearTimeout(this.temporizadorMenu);
    });
  }

  alternarModulo(id: string): void {
    this.moduloAberto.update((atual) => (atual === id ? null : id));
    this.fecharMenu();
  }

  alternarMenu(): void {
    if (this.menuAberto() && !this.menuFechando()) this.fecharMenu();
    else {
      clearTimeout(this.temporizadorMenu);
      this.menuFechando.set(false);
      this.menuAberto.set(true);
    }
  }

  fecharMenu(): void {
    if (!this.menuAberto() || this.menuFechando()) return;
    this.menuFechando.set(true);
    this.temporizadorMenu = setTimeout(() => {
      this.menuAberto.set(false);
      this.menuFechando.set(false);
    }, DURACAO_FECHAR_MENU);
  }

  /** Clique fora do Gerenciar fecha o menu. */
  @HostListener('document:pointerdown', ['$event'])
  clicouFora(evento: PointerEvent): void {
    if (!this.menuAberto()) return;
    const ancora = this.ancoraMenu()?.nativeElement;
    if (ancora && !ancora.contains(evento.target as Node)) this.fecharMenu();
  }

  @HostListener('document:keydown.escape', ['$event'])
  fecharModulo(evento: Event): void {
    if (this.confirmando() || this.pedindoNome()) return;
    // O Esc fecha primeiro o menu, depois o módulo aberto; só então volta de tela.
    if (this.menuAberto() && !this.menuFechando()) {
      evento.preventDefault();
      this.fecharMenu();
      return;
    }
    if (!this.moduloAberto()) return;
    evento.preventDefault();   // o Esc fechou o módulo: o próximo é que volta de tela
    this.moduloAberto.set(null);
  }

  async carregar(id: string): Promise<void> {
    clearTimeout(this.temporizador);
    try {
      const curso = await this.api.obter(id);
      this.curso.set(curso);
      this.erro.set(null);
      // Enquanto a IA trabalha, atualiza a tela sozinho.
      if (STATUS_EM_ANDAMENTO.has(curso.status)) this.temporizador = setTimeout(() => this.carregar(id), 2500);
      // A capa chega alguns segundos depois do roteiro: continua atualizando, mais devagar, até ela aparecer.
      else if (curso.capaPendente) this.temporizador = setTimeout(() => this.carregar(id), 4000);
      await this.carregarExtras(curso);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  /** PDF, audiolivro e certificado. Enquanto algum está sendo gerado, consulta de novo. */
  private async carregarExtras(curso: CursoDetalhe): Promise<void> {
    clearTimeout(this.temporizadorExtras);
    const [derivados, certificado, kit] = await Promise.all([
      curso.acoes.includes('baixar_pdf') ? this.api.derivados(curso.id).catch(() => null) : Promise.resolve(null),
      curso.inscricao?.concluidaEm ? this.api.certificado(curso.id).catch(() => null) : Promise.resolve(null),
      curso.somenteLeitura || curso.acoes.includes('inscrever') ? Promise.resolve([]) : this.api.kit(curso.id).catch(() => []),
    ]);
    this.derivados.set(derivados);
    this.kit.set(kit);
    this.certificado.set(certificado);

    const gerando =
      (derivados && [derivados.pdf, derivados.audiolivro].some((d) => d.status === 'pendente' || d.status === 'processando'))
      || certificado?.status === 'gerando';
    if (gerando) this.temporizadorExtras = setTimeout(() => this.carregarExtras(curso), 3000);
  }

  baixarModelo(modelo: BlocoModelo): void {
    baixarModelo(modelo);
  }

  async pedirDerivado(tipo: 'pdf' | 'audiolivro'): Promise<void> {
    const curso = this.curso();
    if (!curso) return;
    try {
      await this.api.solicitarDerivado(curso.id, tipo);
      await this.carregarExtras(curso);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  async emitirCertificado(): Promise<void> {
    const curso = this.curso();
    const atual = this.certificado();
    if (!curso || !atual) return;
    // Primeira emissão sem nome salvo: pede o nome completo antes.
    if (!atual.nomeSalvo && !this.pedindoNome()) {
      this.pedindoNome.set(true);
      return;
    }
    this.erroCertificado.set(null);
    try {
      this.certificado.set(await this.api.emitirCertificado(curso.id, this.nomeCompleto().trim() || undefined));
      this.pedindoNome.set(false);
      await this.carregarExtras(curso);
    } catch (e) {
      this.erroCertificado.set(mensagensDeErro(e)[0]);
    }
  }

  pedirAcao(acao: Acao): void {
    this.fecharMenu();
    if (acao === 'inspecionar') {
      void this.router.navigate(['/curso', this.id(), 'inspecionar']);
      return;
    }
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
