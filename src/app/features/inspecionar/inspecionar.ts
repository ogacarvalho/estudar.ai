import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { mensagensDeErro } from '../../core/api/erros';
import { ChamadaCompleta, Inspecao, InspecaoApi, PedidoAtual } from '../../core/api/inspecao.api';
import { Abas, OpcaoAba } from './abas';
import { AulaInspecaoDetalhe } from './aula-inspecao';
import { Avisos } from './avisos';
import { Codigo } from './codigo';
import { dataHora, numero, segundos, usd } from './formatos';
import { PedidoIa } from './pedido-ia';

type Aba = 'geral' | 'genero' | 'roteiro' | 'aulas' | 'chamadas' | 'arquivos' | 'fila';

const DURACAO_TROCA = 180;
const ATUALIZACAO_MS = 4000;
const ROTULO_ETAPA: Record<string, string> = {
  triagem: 'Triagem', juiz_similaridade: 'Juiz de similaridade', roteiro: 'Roteiro', aula: 'Aula', imagem: 'Imagem',
};

const ROTULO_ACESSO: Record<string, string> = {
  ver_curso: 'Viu o curso', inspecionar: 'Inspecionou', exportar: 'Exportou o JSON', arquivar: 'Excluiu (moderação)',
};

/**
 * Ferramenta de depuração do admin: tudo sobre um curso — o que foi pedido à IA, o que ela entregou,
 * o que o sistema salvou e o diagnóstico automático das regras dos prompts.
 */
@Component({
  selector: 'app-inspecionar',
  imports: [RouterLink, Abas, AulaInspecaoDetalhe, Avisos, Codigo, PedidoIa],
  templateUrl: './inspecionar.html',
  styleUrls: ['./inspecao-comum.css', './inspecionar.css'],
})
export class Inspecionar {
  private readonly api = inject(InspecaoApi);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  /** Vem da rota (/curso/:id/inspecionar). */
  readonly id = input.required<string>();

  readonly dados = signal<Inspecao | null>(null);
  readonly erro = signal<string | null>(null);
  readonly atualizando = signal(false);

  readonly aba = signal<Aba>('geral');
  readonly abaExibida = signal<Aba>('geral');
  readonly trocando = signal(false);

  readonly aulaEscolhida = signal<string | null>(null);
  readonly chamadaEscolhida = signal<string | null>(null);
  readonly chamada = signal<ChamadaCompleta | null>(null);
  readonly carregandoChamada = signal(false);
  readonly pedidoRoteiro = signal<PedidoAtual | null>(null);
  readonly roteiroAberto = signal<number | null>(null);

  readonly numero = numero;
  readonly usd = usd;
  readonly segundos = segundos;
  readonly dataHora = dataHora;
  readonly rotuloEtapa = (etapa: string) => ROTULO_ETAPA[etapa] ?? etapa;
  readonly rotuloAcesso = (acao: string) => ROTULO_ACESSO[acao] ?? acao;

  readonly aulas = computed(() =>
    (this.dados()?.modulos ?? []).flatMap((m) => m.aulas.map((a) => ({ ...a, rotulo: `${m.ordem}.${a.ordem}`, modulo: m.titulo }))));
  readonly aulaAtual = computed(() => {
    const aulas = this.aulas();
    return aulas.find((a) => a.id === this.aulaEscolhida()) ?? aulas[0] ?? null;
  });
  readonly rotuloAula = computed(() => new Map(this.aulas().map((a) => [a.id, `${a.rotulo} ${a.titulo}`])));
  readonly chamadasDaAula = computed(() => {
    const id = this.aulaAtual()?.id;
    return (this.dados()?.chamadas ?? []).filter((c) => c.aulaId === id);
  });

  readonly avisosAulas = computed(() =>
    this.aulas().reduce((t, a) => t + (a.diagnostico?.avisos.filter((x) => x.nivel === 'atencao').length ?? 0), 0));
  readonly avisosRoteiro = computed(() => this.dados()?.roteiro?.diagnostico.avisos.filter((a) => a.nivel === 'atencao').length ?? 0);
  readonly falhasChamadas = computed(() => (this.dados()?.chamadas ?? []).filter((c) => !c.sucesso).length);
  readonly jobsAtivos = computed(() => (this.dados()?.jobs ?? []).filter((j) => j.status === 'pendente' || j.status === 'executando').length);

  readonly totaisChamadas = computed(() => {
    const lista = this.dados()?.chamadas ?? [];
    return {
      entrada: lista.reduce((t, c) => t + c.tokensEntrada + c.tokensCacheEscrita, 0),
      cache: lista.reduce((t, c) => t + c.tokensCacheLeitura, 0),
      saida: lista.reduce((t, c) => t + c.tokensSaida, 0),
      custo: lista.reduce((t, c) => t + c.custoUsd, 0),
      duracao: lista.reduce((t, c) => t + c.duracaoMs, 0),
    };
  });
  readonly percentualOrcamento = computed(() => {
    const c = this.dados()?.curso;
    return c && c.orcamentoUsd > 0 ? Math.min(100, Math.round((100 * c.custoUsd) / c.orcamentoUsd)) : 0;
  });
  readonly imagens = computed(() => (this.dados()?.arquivos ?? []).filter((a) => a.tipo === 'capa' || a.tipo === 'imagem_aula'));
  readonly outrosArquivos = computed(() => (this.dados()?.arquivos ?? []).filter((a) => a.tipo !== 'capa' && a.tipo !== 'imagem_aula'));
  readonly chamadaRoteiro = computed(() => [...(this.dados()?.chamadas ?? [])].reverse().find((c) => c.etapa === 'roteiro') ?? null);

  readonly opcoes = computed<OpcaoAba[]>(() => {
    const d = this.dados();
    return [
      { id: 'geral', rotulo: 'Visão geral' },
      { id: 'genero', rotulo: 'Gênero' },
      { id: 'roteiro', rotulo: 'Roteiro', contador: this.avisosRoteiro() || null, alerta: true },
      { id: 'aulas', rotulo: 'Aulas', contador: this.avisosAulas() || null, alerta: true },
      { id: 'chamadas', rotulo: 'Chamadas de IA', contador: d?.chamadas.length ?? null, alerta: this.falhasChamadas() > 0 },
      { id: 'arquivos', rotulo: 'Imagens e arquivos', contador: d?.arquivos.length ?? null },
      { id: 'fila', rotulo: 'Fila', contador: this.jobsAtivos() || null, alerta: true },
    ];
  });

  constructor() {
    // untracked: carregar() lê sinais da página; o efeito só deve reagir à troca de curso.
    effect(() => {
      const id = this.id();
      untracked(() => void this.carregar(id));
    });
    // Aba "Chamadas de IA": carrega a chamada escolhida (padrão: a mais recente).
    effect(() => {
      const id = this.chamadaEscolhida();
      if (id) untracked(() => void this.carregarChamada(id));
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  /** Recarrega sem piscar. Enquanto houver jobs na fila, atualiza sozinho para acompanhar a geração ao vivo. */
  async carregar(id: string): Promise<void> {
    clearTimeout(this.temporizador);
    this.atualizando.set(this.dados() !== null);
    try {
      const dados = await this.api.inspecao(id);
      this.dados.set(dados);
      this.erro.set(null);
      if (!this.chamadaEscolhida() && dados.chamadas.length > 0) this.chamadaEscolhida.set(dados.chamadas[dados.chamadas.length - 1].id);
      if (this.jobsAtivos() > 0) this.temporizador = setTimeout(() => this.carregar(id), ATUALIZACAO_MS);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    } finally {
      this.atualizando.set(false);
    }
  }

  /** O conteúdo atual esmaece, o novo entra subindo (mesmo movimento da biblioteca). */
  trocarAba(aba: string): void {
    if (aba === this.aba()) return;
    this.aba.set(aba as Aba);
    this.trocando.set(true);
    setTimeout(() => {
      this.abaExibida.set(this.aba());
      this.trocando.set(false);
    }, DURACAO_TROCA);
  }

  abrirChamada(id: string): void {
    this.chamadaEscolhida.set(id);
    this.trocarAba('chamadas');
  }

  abrirAula(id: string): void {
    this.aulaEscolhida.set(id);
    this.trocarAba('aulas');
  }

  async verPedidoRoteiro(): Promise<void> {
    try {
      this.pedidoRoteiro.set(await this.api.pedidoRoteiro(this.id()));
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  alternarModuloRoteiro(i: number): void {
    this.roteiroAberto.update((atual) => (atual === i ? null : i));
  }

  exportar(): void {
    window.location.href = this.api.urlExportar(this.id());
  }

  private async carregarChamada(id: string): Promise<void> {
    this.carregandoChamada.set(true);
    try {
      this.chamada.set(await this.api.chamada(id));
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    } finally {
      this.carregandoChamada.set(false);
    }
  }

  duracaoJob(inicio: string | null, fim: string | null): string {
    return inicio && fim ? segundos(new Date(fim).getTime() - new Date(inicio).getTime()) : '—';
  }

  rotuloAlvo(alvoId: string): string {
    const d = this.dados();
    if (!d) return alvoId;
    if (alvoId === d.curso.id) return 'Curso';
    const aula = this.rotuloAula().get(alvoId);
    if (aula) return `Aula ${aula}`;
    const arquivo = d.arquivos.find((a) => a.id === alvoId);
    return arquivo ? `Arquivo · ${arquivo.tipo}` : 'Inscrição';
  }

  tamanho(bytes: number | null): string {
    if (!bytes) return '—';
    return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  }
}
