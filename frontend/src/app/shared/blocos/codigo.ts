import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import type { HLJSApi, LanguageFn } from 'highlight.js';

/**
 * Linguagens com destaque de sintaxe. Cada uma é um pedaço separado do bundle, carregado só quando uma aula usa:
 * o núcleo do highlight.js + as linguagens que aparecem na aula.
 */
const LINGUAGENS: Record<string, { nome: string; carregar?: () => Promise<{ default: LanguageFn }> }> = {
  javascript: { nome: 'JavaScript', carregar: () => import('highlight.js/lib/languages/javascript') },
  typescript: { nome: 'TypeScript', carregar: () => import('highlight.js/lib/languages/typescript') },
  python: { nome: 'Python', carregar: () => import('highlight.js/lib/languages/python') },
  csharp: { nome: 'C#', carregar: () => import('highlight.js/lib/languages/csharp') },
  java: { nome: 'Java', carregar: () => import('highlight.js/lib/languages/java') },
  kotlin: { nome: 'Kotlin', carregar: () => import('highlight.js/lib/languages/kotlin') },
  swift: { nome: 'Swift', carregar: () => import('highlight.js/lib/languages/swift') },
  go: { nome: 'Go', carregar: () => import('highlight.js/lib/languages/go') },
  rust: { nome: 'Rust', carregar: () => import('highlight.js/lib/languages/rust') },
  php: { nome: 'PHP', carregar: () => import('highlight.js/lib/languages/php') },
  ruby: { nome: 'Ruby', carregar: () => import('highlight.js/lib/languages/ruby') },
  c: { nome: 'C', carregar: () => import('highlight.js/lib/languages/c') },
  cpp: { nome: 'C++', carregar: () => import('highlight.js/lib/languages/cpp') },
  xml: { nome: 'HTML', carregar: () => import('highlight.js/lib/languages/xml') },
  css: { nome: 'CSS', carregar: () => import('highlight.js/lib/languages/css') },
  sql: { nome: 'SQL', carregar: () => import('highlight.js/lib/languages/sql') },
  bash: { nome: 'Terminal', carregar: () => import('highlight.js/lib/languages/bash') },
  json: { nome: 'JSON', carregar: () => import('highlight.js/lib/languages/json') },
  yaml: { nome: 'YAML', carregar: () => import('highlight.js/lib/languages/yaml') },
  dart: { nome: 'Dart', carregar: () => import('highlight.js/lib/languages/dart') },
  r: { nome: 'R', carregar: () => import('highlight.js/lib/languages/r') },
  vba: { nome: 'VBA', carregar: () => import('highlight.js/lib/languages/vbnet') },
  excel: { nome: 'Fórmula', carregar: () => import('highlight.js/lib/languages/excel') },
  texto: { nome: 'Texto' },
};

/** Nomes que a IA escreve para a mesma linguagem (ex.: "C#", "js", "html", "shell"). */
const APELIDOS: Record<string, string> = {
  js: 'javascript', node: 'javascript', nodejs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', 'c#': 'csharp', cs: 'csharp', 'c++': 'cpp', html: 'xml', htm: 'xml', svg: 'xml',
  sh: 'bash', shell: 'bash', terminal: 'bash', zsh: 'bash', powershell: 'bash', cmd: 'bash', console: 'bash',
  golang: 'go', rb: 'ruby', kt: 'kotlin', yml: 'yaml', vb: 'vba', vbnet: 'vba', 'fórmula': 'excel', formula: 'excel',
  'google sheets': 'excel', sheets: 'excel', planilha: 'excel', text: 'texto', txt: 'texto', plaintext: 'texto', '': 'texto',
};

export function idLinguagem(linguagem: string | null | undefined): string {
  const chave = (linguagem ?? '').trim().toLowerCase();
  return LINGUAGENS[chave] ? chave : APELIDOS[chave] ?? chave;
}

export function nomeLinguagem(linguagem: string | null | undefined): string {
  return LINGUAGENS[idLinguagem(linguagem)]?.nome ?? (linguagem ?? '').trim();
}

let nucleo: Promise<HLJSApi> | null = null;
const registradas = new Map<string, Promise<boolean>>();

/** Carrega o núcleo e a linguagem (uma vez só por sessão); devolve o highlight.js pronto, ou null sem suporte. */
async function prepararDestaque(id: string): Promise<HLJSApi | null> {
  const def = LINGUAGENS[id];
  if (!def?.carregar) return null;
  nucleo ??= import('highlight.js/lib/core').then((m) => m.default);
  const hljs = await nucleo;
  if (!registradas.has(id)) {
    registradas.set(id, def.carregar().then((m) => { hljs.registerLanguage(id, m.default); return true; }).catch(() => false));
  }
  return (await registradas.get(id)) ? hljs : null;
}

/**
 * Bloco de código da aula: nome do arquivo (ou da linguagem), botão de copiar, destaque de sintaxe e números de
 * linha. Até o destaque carregar, o código aparece puro (sem salto de layout: mesma fonte e mesmo tamanho).
 */
@Component({
  selector: 'app-codigo',
  template: `
    <div class="cabecalho">
      <span class="rotulo">
        @if (arquivo()) { <span class="arquivo">{{ arquivo() }}</span> }
        <span class="linguagem">{{ nome() }}</span>
      </span>
      <button type="button" class="copiar" [class.copiado]="copiado()" (click)="copiar()" [attr.aria-label]="copiado() ? 'Código copiado' : 'Copiar código'">
        <span class="estado normal" aria-hidden="true">Copiar</span>
        <span class="estado feito" aria-hidden="true">Copiado ✓</span>
      </button>
    </div>
    <div class="corpo">
      @if (numerar()) {
        <ol class="numeros" aria-hidden="true">@for (n of numeros(); track n) {<li>{{ n }}</li>}</ol>
      }
      @if (html(); as h) {
        <pre class="codigo"><code class="hljs" [innerHTML]="h"></code></pre>
      } @else {
        <pre class="codigo"><code>{{ texto() }}</code></pre>
      }
    </div>
    @if (saida()) {
      <!-- O que aparece ao rodar (escrito pelo redator e conferido pelo revisor): vale para qualquer linguagem. -->
      <div class="saida">
        <span class="rotulo-saida">{{ idLinguagem() === 'excel' ? 'Resultado' : 'Ao rodar, aparece' }}</span>
        <pre><code>{{ saida() }}</code></pre>
      </div>
    }
  `,
  styles: `
    :host { display: block; overflow: hidden; border: 1px solid var(--cor-borda); border-radius: var(--raio-md); background: var(--codigo-fundo); }
    .cabecalho { display: flex; align-items: center; justify-content: space-between; gap: var(--esp-3); padding: var(--esp-2) var(--esp-2) var(--esp-2) var(--esp-4); border-bottom: 1px solid var(--cor-borda); }
    .rotulo { display: flex; align-items: baseline; gap: var(--esp-2); min-width: 0; font-size: var(--texto-xs); }
    .arquivo { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--fonte-mono); color: var(--cor-texto); }
    .linguagem { color: var(--cor-texto-suave); letter-spacing: 0.02em; }

    .copiar { position: relative; display: grid; padding: var(--esp-1) var(--esp-3); border: 0; border-radius: var(--raio-total); background: transparent; color: var(--cor-texto-suave); font: inherit; font-size: var(--texto-xs); cursor: pointer; transition: background var(--duracao-rapida) var(--curva-padrao), color var(--duracao-rapida) var(--curva-padrao); }
    .copiar:hover { background: color-mix(in srgb, var(--cor-texto) 7%, transparent); color: var(--cor-texto); }
    .copiar:focus-visible { outline: 2px solid var(--cor-acao); outline-offset: 2px; }
    /* Os dois rótulos ocupam a mesma célula e trocam com fade (nada de troca seca). */
    .estado { grid-area: 1 / 1; text-align: center; transition: opacity var(--duracao-padrao) var(--curva-padrao), transform var(--duracao-padrao) var(--curva-padrao); }
    .feito { opacity: 0; transform: translateY(3px); color: var(--cor-acao); }
    .copiado .normal { opacity: 0; transform: translateY(-3px); }
    .copiado .feito { opacity: 1; transform: none; }

    .corpo { display: flex; overflow-x: auto; font-family: var(--fonte-mono); font-size: var(--texto-sm); line-height: 1.7; }
    .numeros { flex: none; margin: 0; padding: var(--esp-3) var(--esp-2) var(--esp-3) var(--esp-4); list-style: none; text-align: right; color: var(--cor-texto-fraco); user-select: none; font-variant-numeric: tabular-nums; }
    .codigo { flex: 1; margin: 0; padding: var(--esp-3) var(--esp-4); font: inherit; color: var(--codigo-texto); tab-size: 2; }
    .codigo code { font: inherit; }
    .numeros + .codigo { padding-left: var(--esp-2); }

    .saida { display: grid; gap: var(--esp-1); padding: var(--esp-3) var(--esp-4); border-top: 1px solid var(--cor-borda); background: color-mix(in srgb, var(--cor-texto) 3%, transparent); }
    .rotulo-saida { font-size: var(--texto-xs); color: var(--cor-texto-suave); letter-spacing: 0.02em; }
    .saida pre { margin: 0; overflow-x: auto; font-family: var(--fonte-mono); font-size: var(--texto-sm); line-height: 1.7; color: var(--codigo-texto); white-space: pre; }
    .saida code { font: inherit; }

    /* Cores da sintaxe: variáveis dos dois temas (tokens.css). */
    .codigo ::ng-deep :is(.hljs-keyword, .hljs-built_in, .hljs-literal, .hljs-type, .hljs-selector-tag, .hljs-meta .hljs-keyword) { color: var(--codigo-palavra); }
    .codigo ::ng-deep :is(.hljs-string, .hljs-regexp, .hljs-template-string, .hljs-addition, .hljs-selector-attr) { color: var(--codigo-texto-literal); }
    .codigo ::ng-deep :is(.hljs-number, .hljs-symbol, .hljs-bullet, .hljs-variable.constant_) { color: var(--codigo-numero); }
    .codigo ::ng-deep :is(.hljs-title, .hljs-title.function_, .hljs-section, .hljs-selector-id, .hljs-selector-class) { color: var(--codigo-funcao); }
    .codigo ::ng-deep :is(.hljs-attr, .hljs-attribute, .hljs-property, .hljs-name, .hljs-tag, .hljs-params) { color: var(--codigo-atributo); }
    .codigo ::ng-deep :is(.hljs-comment, .hljs-quote, .hljs-deletion, .hljs-meta) { color: var(--codigo-comentario); font-style: italic; }
  `,
})
export class Codigo {
  private readonly sanitizer = inject(DomSanitizer);
  readonly texto = input.required<string>();
  readonly linguagem = input<string | null | undefined>(null);
  readonly arquivo = input<string | null | undefined>(null);
  /** O que aparece ao rodar o código (null quando o código não mostra nada sozinho). */
  readonly saida = input<string | null | undefined>(null);
  readonly idLinguagem = computed(() => idLinguagem(this.linguagem()));

  readonly nome = computed(() => nomeLinguagem(this.linguagem()) || 'Código');
  private readonly linhas = computed(() => (this.texto() ?? '').replace(/\n+$/, '').split('\n').length);
  /** Números de linha só quando ajudam a acompanhar a explicação (códigos de uma ou duas linhas ficam limpos). */
  readonly numerar = computed(() => this.linhas() > 2);
  readonly numeros = computed(() => Array.from({ length: this.linhas() }, (_, i) => i + 1));
  readonly html = signal<SafeHtml | null>(null);
  readonly copiado = signal(false);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => void this.destacar(this.texto() ?? '', idLinguagem(this.linguagem())));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  private async destacar(texto: string, id: string): Promise<void> {
    const hljs = await prepararDestaque(id);
    if (!hljs || texto !== this.texto()) return;
    const { value } = hljs.highlight(texto.replace(/\n+$/, ''), { language: id, ignoreIllegals: true });
    // O highlight.js escapa o código e só gera <span class="hljs-…">: seguro para innerHTML.
    this.html.set(this.sanitizer.bypassSecurityTrustHtml(value));
  }

  async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.texto());
    } catch {
      return;   // sem permissão de área de transferência: o botão não finge que copiou
    }
    this.copiado.set(true);
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.copiado.set(false), 1800);
  }
}
