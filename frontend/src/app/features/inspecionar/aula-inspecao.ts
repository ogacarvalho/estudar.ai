import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { mensagensDeErro } from '../../core/api/erros';
import { AulaInspecao, ChamadaCompleta, ChamadaResumo, InspecaoApi, PedidoAtual } from '../../core/api/inspecao.api';
import { Abas, OpcaoAba } from './abas';
import { Avisos } from './avisos';
import { Codigo } from './codigo';
import { dataHora, numero, usd } from './formatos';
import { PedidoIa } from './pedido-ia';

type SubAba = 'visao' | 'chamada' | 'conteudo' | 'narracao';

/** Detalhe de uma aula na ferramenta Inspecionar. */
@Component({
  selector: 'app-aula-inspecao',
  imports: [RouterLink, Abas, Avisos, Codigo, PedidoIa],
  templateUrl: './aula-inspecao.html',
  styleUrls: ['./inspecao-comum.css', './aula-inspecao.css'],
})
export class AulaInspecaoDetalhe {
  private readonly api = inject(InspecaoApi);

  readonly cursoId = input.required<string>();
  readonly aula = input.required<AulaInspecao>();
  readonly rotulo = input.required<string>();
  /** Chamadas de IA desta aula, da mais antiga para a mais recente. */
  readonly chamadas = input.required<ChamadaResumo[]>();

  readonly subAba = signal<SubAba>('visao');
  readonly chamadaEscolhida = signal<string | null>(null);
  readonly pedido = signal<ChamadaCompleta | PedidoAtual | null>(null);
  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);

  readonly opcoes = computed<OpcaoAba[]>(() => [
    { id: 'visao', rotulo: 'Diagnóstico e plano', contador: this.atencoes() || null, alerta: true },
    { id: 'chamada', rotulo: 'Chamada de IA', contador: this.chamadas().length || null },
    { id: 'conteudo', rotulo: 'Conteúdo salvo' },
    { id: 'narracao', rotulo: 'Narração' },
  ]);
  readonly atencoes = computed(() => this.aula().diagnostico?.avisos.filter((a) => a.nivel === 'atencao').length ?? 0);
  readonly blocos = computed(() => Object.entries(this.aula().diagnostico?.blocos ?? {}));
  readonly chamadasRecentes = computed(() => [...this.chamadas()].reverse());
  // Valores primitivos: a atualização automática da inspeção traz objetos novos, mas só recarrega se o id mudar.
  private readonly aulaId = computed(() => this.aula().id);
  private readonly ultimaChamadaId = computed(() => this.chamadasRecentes()[0]?.id ?? null);

  readonly numero = numero;
  readonly usd = usd;
  readonly dataHora = dataHora;

  constructor() {
    // Trocou de aula: volta para a visão e esquece a chamada carregada.
    effect(() => {
      this.aulaId();
      this.chamadaEscolhida.set(null);
      this.pedido.set(null);
      this.erro.set(null);
    });
    // Aba "Chamada de IA": carrega a chamada escolhida (padrão: a mais recente) ou, sem registro, o pedido atual.
    effect(() => {
      if (this.subAba() !== 'chamada') return;
      const escolhida = this.chamadaEscolhida() ?? this.ultimaChamadaId();
      const aulaId = this.aulaId();
      untracked(() => void this.carregarPedido(aulaId, escolhida));
    });
  }

  private async carregarPedido(aulaId: string, chamadaId: string | null): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      this.pedido.set(chamadaId && chamadaId !== 'atual' ? await this.api.chamada(chamadaId) : await this.api.pedidoAula(aulaId));
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    } finally {
      this.carregando.set(false);
    }
  }
}
