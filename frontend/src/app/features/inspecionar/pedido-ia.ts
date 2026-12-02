import { Component, computed, input } from '@angular/core';
import { ChamadaCompleta, PedidoAtual } from '../../core/api/inspecao.api';
import { Codigo } from './codigo';
import { dataHora, numero, segundos, usd } from './formatos';

/** Nome curto de um bloco de system: a primeira linha com conteúdo. */
function nomeDoBloco(texto: string): string {
  const linha = texto.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? '';
  return linha.length > 60 ? `${linha.slice(0, 60)}…` : linha;
}

/** Um pedido de IA (registrado ou montado agora): configuração, system, mensagem, schema e resposta. */
@Component({
  selector: 'app-pedido-ia',
  imports: [Codigo],
  template: `
    @if (registrada(); as c) {
      <div class="metricas">
        <span class="selo" [class.selo-concluido]="c.sucesso" [class.falha]="!c.sucesso">{{ c.sucesso ? 'Sucesso' : 'Falhou' }}</span>
        <span><strong>{{ c.modelo }}</strong> · esforço {{ c.esforco }} · máx. {{ numero(c.maxTokens) }} tokens</span>
        <span>{{ dataHora(c.criadoEm) }}</span>
        <span>{{ segundos(c.duracaoMs) }}</span>
        <span>entrada {{ numero(c.tokensEntrada) }} · cache lido {{ numero(c.tokensCacheLeitura) }} · cache gravado {{ numero(c.tokensCacheEscrita) }} · saída {{ numero(c.tokensSaida) }}</span>
        <span>{{ usd(c.custoUsd, 5) }}</span>
      </div>
      @if (c.erro) { <p class="erro">{{ c.erro }}</p> }
    } @else {
      <div class="metricas">
        <span class="selo">Montado agora</span>
        <span><strong>{{ pedido().modelo }}</strong> · esforço {{ pedido().esforco }} · máx. {{ numero(pedido().maxTokens) }} tokens</span>
      </div>
      @if (observacao(); as o) { <p class="texto-suave nota">{{ o }}</p> }
    }

    <div class="partes">
      @for (bloco of pedido().system; track $index) {
        <app-codigo [titulo]="'System ' + ($index + 1) + ' · ' + nome(bloco)" [valor]="bloco" />
      }
      <app-codigo titulo="Mensagem do usuário" [valor]="pedido().mensagem" />
      <app-codigo titulo="Schema da resposta (saída estruturada)" [valor]="pedido().schema" />
      @if (registrada(); as c) {
        @if (c.resposta) { <app-codigo titulo="Resposta da IA (bruta, antes de filtros)" [valor]="c.resposta" /> }
      }
    </div>
  `,
  styles: `
    .metricas { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2) var(--esp-4); font-size: var(--texto-xs); color: var(--cor-texto-suave); }
    .metricas strong { color: var(--cor-texto); font-weight: var(--peso-medio); }
    .selo.falha { background: rgba(220, 38, 38, 0.1); color: var(--vermelho-600); }
    .nota { margin-top: var(--esp-2); font-size: var(--texto-xs); }
    .erro { margin-top: var(--esp-2); }
    .partes { display: grid; gap: var(--esp-3); margin-top: var(--esp-4); }
  `,
})
export class PedidoIa {
  readonly pedido = input.required<ChamadaCompleta | PedidoAtual>();
  readonly registrada = computed(() => ('id' in this.pedido() ? (this.pedido() as ChamadaCompleta) : null));
  readonly observacao = computed(() => ('observacao' in this.pedido() ? (this.pedido() as PedidoAtual).observacao : null));
  readonly nome = nomeDoBloco;
  readonly numero = numero;
  readonly usd = usd;
  readonly segundos = segundos;
  readonly dataHora = dataHora;
}
