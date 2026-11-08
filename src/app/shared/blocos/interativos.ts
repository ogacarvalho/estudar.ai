import { Component, DestroyRef, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { BlocoCalculadora, BlocoModelo, UnidadeCalculo } from '../../core/api/modelos';
import { avaliar } from './expressao';
import { Markdown } from './renderizadores';

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const CENTAVOS = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

/** Valor inicial no campo, como o aluno escreveria: 1,50 (reais sempre com centavos) · 30 · 12. */
function textoInicial(valor: number, unidade: UnidadeCalculo): string {
  return unidade === 'reais' ? CENTAVOS.format(valor) : NUMERO.format(valor).replace(/\./g, '');
}

/** Valor formatado para leitura: R$ 1.268,25 · 1,5% · 12 meses. */
export function formatarValor(valor: number, unidade: UnidadeCalculo, sufixo: string | null): string {
  if (!Number.isFinite(valor)) return '—';
  if (unidade === 'reais') return REAIS.format(valor);
  if (unidade === 'porcentagem') return `${NUMERO.format(valor)}%`;
  return sufixo ? `${NUMERO.format(valor)} ${sufixo}` : NUMERO.format(valor);
}

/** "1.234,5" ou "1234.5" → 1234.5. Com vírgula, o ponto é separador de milhar (jeito brasileiro). */
export function lerNumero(texto: string): number {
  const limpo = texto.trim().replace(/\s|R\$|%/g, '');
  if (!limpo) return NaN;
  return Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo);
}

/** Calculadora interativa: o aluno troca os valores (com os próprios números) e vê o resultado na hora. */
@Component({
  selector: 'app-calculadora',
  imports: [Markdown],
  template: `
    <h4 class="titulo-bloco">{{ bloco().titulo }}</h4>
    <div class="campos">
      @for (v of bloco().variaveis; track v.nome; let i = $index) {
        <label class="campo-calc">
          <span class="rotulo">{{ v.rotulo }}</span>
          <span class="entrada">
            @if (v.unidade === 'reais') { <span class="unidade">R$</span> }
            <input type="text" inputmode="decimal" [value]="textos()[i]" (input)="mudar(i, $any($event.target).value)" />
            @if (v.unidade === 'porcentagem') { <span class="unidade">%</span> }
            @else if (v.sufixo) { <span class="unidade">{{ v.sufixo }}</span> }
          </span>
        </label>
      }
    </div>
    <div class="resultados" aria-live="polite">
      @for (r of resultados(); track $index; let i = $index) {
        <div class="resultado">
          <span class="rotulo">{{ r.rotulo }}</span>
          <strong>{{ textoExibido(i) }}</strong>
        </div>
      }
    </div>
    <div class="rodape-calc">
      <app-markdown class="explicacao" [texto]="bloco().explicacao" />
      @if (alterada()) { <button type="button" class="botao-texto" (click)="restaurar()">Voltar ao exemplo</button> }
    </div>
  `,
  styles: `
    :host { display: grid; gap: var(--esp-4); }
    .campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--esp-3); }
    .campo-calc { display: grid; gap: 6px; }
    .rotulo { font-size: var(--texto-xs); color: var(--cor-texto-suave); }
    .entrada { display: flex; align-items: center; gap: 6px; padding: 8px 12px; border: 1px solid var(--cor-borda); border-radius: var(--raio-md); background: var(--cor-superficie); transition: border-color var(--duracao-rapida); }
    .entrada:focus-within { border-color: var(--cor-acao); }
    .entrada input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--cor-texto); font: inherit; font-size: var(--texto-md); font-variant-numeric: tabular-nums; }
    .unidade { flex: none; font-size: var(--texto-sm); color: var(--cor-texto-suave); }
    .resultados { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--esp-3); }
    .resultado { display: grid; gap: 4px; padding: var(--esp-3) var(--esp-4); border-radius: var(--raio-md); background: var(--cor-acao-fundo); }
    .resultado .rotulo { color: var(--cor-acao-texto); opacity: 0.85; }
    .resultado strong { font-size: var(--texto-xl); font-weight: var(--peso-forte); color: var(--cor-acao-texto); font-variant-numeric: tabular-nums; transition: opacity var(--duracao-rapida); }
    .rodape-calc { display: grid; gap: var(--esp-2); }
    .explicacao { font-size: var(--texto-sm); color: var(--cor-texto-2); }
    .botao-texto { justify-self: start; font-size: var(--texto-xs); }
  `,
})
export class Calculadora {
  readonly bloco = input.required<BlocoCalculadora>();

  /** O que está escrito em cada campo (o aluno pode digitar "1.500,00"). */
  readonly textos = linkedSignal(() => this.bloco().variaveis.map((v) => textoInicial(v.valor, v.unidade)));
  readonly alterada = signal(false);

  readonly resultados = computed(() => {
    const valores: Record<string, number> = {};
    this.bloco().variaveis.forEach((v, i) => (valores[v.nome] = lerNumero(this.textos()[i])));
    const invalido = Object.values(valores).some((x) => !Number.isFinite(x));
    return this.bloco().resultados.map((r) => {
      let valor = NaN;
      if (!invalido) {
        try { valor = avaliar(r.formula, valores); } catch { valor = NaN; }
      }
      return { rotulo: r.rotulo, valor, unidade: r.unidade, sufixo: r.sufixo };
    });
  });

  /** Valores na tela: ao mudar um campo, cada resultado conta até o novo valor (em vez de trocar seco). */
  private readonly exibidos = signal<number[]>([]);
  private quadro = 0;

  textoExibido(i: number): string {
    const r = this.resultados()[i];
    return formatarValor(this.exibidos()[i] ?? r.valor, r.unidade, r.sufixo);
  }

  constructor() {
    effect(() => {
      const alvos = this.resultados().map((r) => r.valor);
      const inicio = untracked(this.exibidos);
      cancelAnimationFrame(this.quadro);
      // Primeira vez, valor inválido ou movimento reduzido: mostra direto.
      if (inicio.length !== alvos.length || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.exibidos.set(alvos);
        return;
      }
      const t0 = performance.now();
      const passo = (agora: number) => {
        const p = Math.min(1, (agora - t0) / 450);
        const suave = 1 - (1 - p) ** 3;
        this.exibidos.set(alvos.map((alvo, i) =>
          Number.isFinite(alvo) && Number.isFinite(inicio[i]) ? inicio[i] + (alvo - inicio[i]) * suave : alvo));
        if (p < 1) this.quadro = requestAnimationFrame(passo);
      };
      this.quadro = requestAnimationFrame(passo);
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.quadro));
  }

  mudar(indice: number, texto: string): void {
    this.textos.update((lista) => lista.map((t, i) => (i === indice ? texto : t)));
    this.alterada.set(true);
  }

  restaurar(): void {
    this.textos.set(this.bloco().variaveis.map((v) => textoInicial(v.valor, v.unidade)));
    this.alterada.set(false);
  }
}

// ── Modelos para baixar ──

/** Nome de arquivo a partir do título: "Planilha do mês" → "planilha-do-mes". */
function nomeArquivo(titulo: string): string {
  return titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modelo';
}

/** CSV que o Excel em português abre direto: separador ";" e BOM para os acentos. */
export function paraCsv(colunas: string[], linhas: string[][]): string {
  const celula = (c: string) => (/[;"\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return '﻿' + [colunas, ...linhas].map((l) => l.map((c) => celula(c ?? '')).join(';')).join('\r\n');
}

export function baixarModelo(modelo: BlocoModelo): void {
  const planilha = modelo.formato === 'planilha';
  const conteudo = planilha ? paraCsv(modelo.colunas ?? [], modelo.linhas ?? []) : `${modelo.titulo}\n\n${modelo.texto ?? ''}\n`;
  const arquivo = new Blob([conteudo], { type: planilha ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(arquivo);
  link.download = `${nomeArquivo(modelo.titulo)}.${planilha ? 'csv' : 'txt'}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Modelo pronto para baixar e usar (planilha ou texto), com uma prévia. */
@Component({
  selector: 'app-modelo',
  imports: [Markdown],
  template: `
    <div class="topo">
      <div>
        <p class="sobretitulo">{{ bloco().formato === 'planilha' ? 'Planilha para usar' : 'Modelo para usar' }}</p>
        <h4 class="titulo-bloco">{{ bloco().titulo }}</h4>
      </div>
    </div>
    <p class="descricao">{{ bloco().descricao }}</p>

    @if (bloco().formato === 'planilha') {
      <div class="previa tabela-rolagem">
        <table>
          <thead><tr>@for (c of bloco().colunas ?? []; track $index) { <th>{{ c }}</th> }</tr></thead>
          <tbody>
            @for (l of (bloco().linhas ?? []).slice(0, 5); track $index) {
              <tr>@for (c of l; track $index) { <td>{{ c }}</td> }</tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="previa texto"><app-markdown [texto]="bloco().texto ?? ''" /></div>
    }

    <div class="acoes">
      <button type="button" class="botao botao-acao botao-md" (click)="baixar()">
        {{ bloco().formato === 'planilha' ? 'Baixar planilha (.csv)' : 'Baixar (.txt)' }}
      </button>
      @if (bloco().formato === 'texto') {
        <button type="button" class="botao botao-neutro botao-md" (click)="copiar()">{{ copiado() ? 'Copiado ✓' : 'Copiar' }}</button>
      }
    </div>
  `,
  styles: `
    :host { display: grid; gap: var(--esp-3); }
    .descricao { margin: 0; font-size: var(--texto-sm); color: var(--cor-texto-2); }
    .previa { max-height: 260px; overflow: auto; padding: var(--esp-3); border: 1px solid var(--cor-borda); border-radius: var(--raio-md); background: var(--cor-superficie); }
    .previa.texto { font-size: var(--texto-sm); }
    table { width: 100%; border-collapse: collapse; font-size: var(--texto-xs); }
    th, td { padding: 6px 8px; border-bottom: 1px solid var(--cor-borda); text-align: left; white-space: nowrap; }
    th { color: var(--cor-texto-suave); font-weight: var(--peso-medio); }
    .acoes { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
  `,
})
export class Modelo {
  readonly bloco = input.required<BlocoModelo>();
  readonly copiado = signal(false);

  baixar(): void {
    baixarModelo(this.bloco());
  }

  async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.bloco().texto ?? '');
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2000);
    } catch { /* sem permissão de área de transferência: o botão de baixar continua */ }
  }
}
