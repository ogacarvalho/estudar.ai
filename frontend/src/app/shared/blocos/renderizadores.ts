import { Component, DestroyRef, ElementRef, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import katex from 'katex';
import { marked } from 'marked';

/** Markdown → HTML sanitizado (DOMPurify). */
@Component({
  selector: 'app-markdown',
  template: `<div class="markdown" [innerHTML]="html()"></div>`,
})
export class Markdown {
  private readonly sanitizer = inject(DomSanitizer);
  readonly texto = input.required<string>();
  readonly html = signal<SafeHtml>('');

  constructor() {
    effect(() => {
      const bruto = marked.parse(this.texto() ?? '', { async: false, gfm: true, breaks: false });
      this.html.set(this.sanitizer.bypassSecurityTrustHtml(DOMPurify.sanitize(bruto)));
    });
  }
}

/** Fórmula LaTeX renderizada com KaTeX (o HTML do KaTeX usa estilos inline, por isso o bypass após sanitizar). */
@Component({
  selector: 'app-formula',
  template: `<div class="formula" [innerHTML]="html()"></div>`,
  styles: `.formula { overflow-x: auto; padding: var(--esp-2) 0; font-size: 1.15em; }`,
})
export class Formula {
  private readonly sanitizer = inject(DomSanitizer);
  readonly latex = input.required<string>();
  readonly html = signal<SafeHtml>('');

  constructor() {
    effect(() => {
      const bruto = katex.renderToString(this.latex(), { throwOnError: false, displayMode: true, output: 'html' });
      this.html.set(this.sanitizer.bypassSecurityTrustHtml(DOMPurify.sanitize(bruto)));
    });
  }
}

/** Imagem da aula que amplia ao clicar (LessonImageCard do original). */
@Component({
  selector: 'app-imagem-aula',
  template: `
    @if (abertura()) {
      <!-- Imagem de abertura: larga, com um movimento lento (zoom suave), como a capa de um capítulo. -->
      <figure class="abertura"><img [src]="url()" [alt]="alt()" /></figure>
    } @else {
      <figure>
        <button type="button" class="alternar" [attr.aria-label]="expandida() ? 'Recolher imagem' : 'Expandir imagem'" (click)="expandida.set(!expandida())">
          <img [src]="url()" [alt]="alt()" loading="lazy" [class.expandida]="expandida()" />
        </button>
        @if (legenda()) { <figcaption>{{ legenda() }}</figcaption> }
      </figure>
    }
  `,
  styles: `
    figure { margin: 0; }
    .alternar { display: block; width: 100%; padding: 0; border: 0; border-radius: var(--raio-md); background: none; cursor: zoom-in; }
    img {
      display: block;
      width: 100%;
      max-height: 540px;
      margin: 0 auto;
      object-fit: cover;
      border-radius: var(--raio-md);
      transition: max-height var(--duracao-lenta) ease-in-out;
      animation: aparecer var(--duracao-lenta) ease-out both;
    }
    img.expandida { max-height: 88vh; object-fit: contain; cursor: zoom-out; }
    figcaption { padding: var(--esp-2) var(--esp-1) 0; font-size: var(--texto-xs); line-height: 1.6; color: var(--cor-texto-fraco); }
    .abertura { overflow: hidden; border-radius: var(--raio-lg); aspect-ratio: 21 / 9; background: var(--cor-superficie-3); }
    .abertura img {
      width: 100%; height: 100%; max-height: none; object-fit: cover; border-radius: 0;
      animation: aparecer var(--duracao-lenta) ease-out both, passeio 28s ease-in-out 600ms infinite alternate;
    }
    @keyframes passeio { from { transform: scale(1); } to { transform: scale(1.07) translate(-1%, -1%); } }
    @media (prefers-reduced-motion: reduce) { .abertura img { animation: none; } }
    @media (max-width: 640px) { .abertura { aspect-ratio: 16 / 9; } }
  `,
})
export class ImagemAula {
  /** Imagem de abertura da aula (capa do capítulo): sem legenda nem ampliar, com zoom lento. */
  readonly abertura = input(false);
  readonly url = input.required<string>();
  readonly alt = input('');
  readonly legenda = input('');
  readonly expandida = signal(false);
}

let contadorDiagramas = 0;

const TEMA_ESCURO = { primaryColor: '#232327', primaryTextColor: '#f4f4f5', primaryBorderColor: '#10b981', lineColor: '#a1a1aa', background: '#18181b' };
const TEMA_CLARO = { primaryColor: '#ffffff', primaryTextColor: '#18181b', primaryBorderColor: '#10b981', lineColor: '#6b7280', background: '#f7f9fa' };

/** Pizza, barras/linhas e quadrante na paleta da plataforma: verdes com cinzas, texto legível nos dois temas. */
function GRAFICOS(escuro: boolean): Record<string, unknown> {
  const texto = escuro ? '#e4e4e7' : '#27272a';
  const fatias = ['#059669', '#64748b', '#10b981', '#0f766e', '#94a3b8', '#047857', '#475569', '#34d399'];
  return {
    ...Object.fromEntries(fatias.map((cor, i) => [`pie${i + 1}`, cor])),
    pieSectionTextColor: '#ffffff',
    pieTitleTextColor: texto,
    pieLegendTextColor: texto,
    pieStrokeColor: escuro ? '#18181b' : '#ffffff',
    pieOuterStrokeColor: 'transparent',
    xyChart: {
      backgroundColor: 'transparent',
      plotColorPalette: '#10b981, #64748b, #34d399, #94a3b8',
      titleColor: texto,
      xAxisLabelColor: texto, yAxisLabelColor: texto, xAxisTitleColor: texto, yAxisTitleColor: texto,
      xAxisLineColor: escuro ? '#52525b' : '#d4d4d8', yAxisLineColor: escuro ? '#52525b' : '#d4d4d8',
      xAxisTickColor: escuro ? '#52525b' : '#d4d4d8', yAxisTickColor: escuro ? '#52525b' : '#d4d4d8',
    },
    quadrant1Fill: escuro ? '#1f2a26' : '#ecfdf5', quadrant2Fill: escuro ? '#173d31' : '#d1fae5',
    quadrant3Fill: escuro ? '#232327' : '#f4f4f5', quadrant4Fill: escuro ? '#2a2a2f' : '#fafafa',
    quadrant1TextFill: texto, quadrant2TextFill: texto, quadrant3TextFill: texto, quadrant4TextFill: texto,
    quadrantPointFill: '#10b981', quadrantPointTextFill: texto, quadrantTitleFill: texto,
    quadrantXAxisTextFill: texto, quadrantYAxisTextFill: texto,
    quadrantInternalBorderStrokeFill: escuro ? '#3f3f46' : '#e4e4e7', quadrantExternalBorderStrokeFill: escuro ? '#3f3f46' : '#e4e4e7',
  };
}

/** Diagrama Mermaid → SVG. A biblioteca (grande) só é carregada quando a aula tem diagrama. */
@Component({
  selector: 'app-diagrama',
  template: `
    @if (erro()) {
      <pre class="fallback">{{ codigo() }}</pre>
    } @else {
      <div class="svg" [class.animar]="animar()" [innerHTML]="svg()"></div>
    }
  `,
  styles: `
    .svg { display: flex; justify-content: center; overflow-x: auto; }
    .svg ::ng-deep svg { max-width: 100%; height: auto; }

    /* Entrada animada quando o diagrama aparece na tela (só opacidade em grupos que já têm transform no SVG). */
    .svg ::ng-deep :is(.anim-surgir, .anim-barra, .anim-ponto) { opacity: 0; }
    .svg ::ng-deep .anim-linha { stroke-dasharray: 1; stroke-dashoffset: 1; }
    .svg.animar ::ng-deep .anim-surgir { animation: diag-surgir 520ms ease-out calc(var(--i, 0) * 90ms) forwards; }
    .svg.animar ::ng-deep .anim-barra { transform-box: fill-box; transform-origin: bottom; animation: diag-crescer 700ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--i, 0) * 80ms) forwards; }
    .svg.animar ::ng-deep .anim-ponto { transform-box: fill-box; transform-origin: center; animation: diag-ponto 480ms cubic-bezier(0.34, 1.56, 0.64, 1) calc(var(--i, 0) * 110ms) forwards; }
    .svg.animar ::ng-deep .anim-linha { animation: diag-desenhar 900ms ease-in-out calc(200ms + var(--i, 0) * 120ms) forwards; }
    @keyframes diag-surgir { to { opacity: 1; } }
    @keyframes diag-crescer { from { opacity: 1; transform: scaleY(0); } to { opacity: 1; transform: none; } }
    @keyframes diag-ponto { from { opacity: 0; transform: scale(0.2); } to { opacity: 1; transform: none; } }
    @keyframes diag-desenhar { to { stroke-dashoffset: 0; } }
    @media (prefers-reduced-motion: reduce) {
      .svg ::ng-deep :is(.anim-surgir, .anim-barra, .anim-ponto) { opacity: 1; animation: none !important; }
      .svg ::ng-deep .anim-linha { stroke-dasharray: none; animation: none !important; }
    }
    .fallback { white-space: pre-wrap; font-size: var(--texto-sm); color: var(--cor-texto-suave); }
  `,
})
export class Diagrama {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly codigo = input.required<string>();
  readonly svg = signal<SafeHtml>('');
  readonly erro = signal(false);
  /** Liga a animação de entrada quando o diagrama aparece na tela. */
  readonly animar = signal(false);
  private ultimoCodigo: string | null = null;
  private observador: IntersectionObserver | null = null;

  constructor() {
    effect(() => void this.renderizar(this.codigo()));
    inject(DestroyRef).onDestroy(() => this.observador?.disconnect());
  }

  /**
   * Prepara a entrada animada conforme o tipo do diagrama: barras crescem, linhas e setas se desenham, pontos
   * surgem, fatias e nós aparecem em sequência. Tudo por classes CSS no SVG já pronto (nada muda no desenho).
   */
  private prepararAnimacao(): void {
    const svg = (this.host.nativeElement as HTMLElement).querySelector('svg');
    if (!svg) return;
    const marcar = (seletor: string, classe: string) =>
      svg.querySelectorAll<SVGElement>(seletor).forEach((el, i) => { el.classList.add(classe); el.style.setProperty('--i', String(i)); });
    const desenhar = (seletor: string) =>
      svg.querySelectorAll<SVGPathElement>(seletor).forEach((el, i) => {
        el.setAttribute('pathLength', '1');
        el.classList.add('anim-linha');
        el.style.setProperty('--i', String(i));
      });

    switch (svg.getAttribute('aria-roledescription')) {
      case 'xychart':
        marcar('g[class*="bar-plot"] rect', 'anim-barra');
        desenhar('g[class*="line-plot"] path');
        break;
      case 'pie':
        marcar('path.pieCircle', 'anim-surgir');
        break;
      case 'quadrantChart':
        marcar('g.data-point circle', 'anim-ponto');
        break;
      default:
        marcar('g.node, g.section, g.mindmap-node, g.actor, rect.actor', 'anim-surgir');
        desenhar('path.flowchart-link, .edgePaths path, line.messageLine0, line.messageLine1');
    }

    this.observador?.disconnect();
    this.animar.set(false);
    this.observador = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      this.animar.set(true);
      this.observador?.disconnect();
    }, { threshold: 0.35 });
    this.observador.observe(this.host.nativeElement);
  }

  private async renderizar(codigo: string): Promise<void> {
    // A aula é recarregada enquanto as imagens chegam: não redesenha (nem pisca) se o diagrama não mudou.
    if (codigo === this.ultimoCodigo) return;
    this.ultimoCodigo = codigo;
    try {
      const mermaid = (await import('mermaid')).default;
      const escuro = document.documentElement.dataset['tema'] !== 'claro';
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        fontFamily: getComputedStyle(this.host.nativeElement).fontFamily,
        themeVariables: { ...(escuro ? TEMA_ESCURO : TEMA_CLARO), ...GRAFICOS(escuro) },
      });
      const { svg } = await mermaid.render(`diagrama-${++contadorDiagramas}`, codigo);
      this.svg.set(this.sanitizer.bypassSecurityTrustHtml(svg));   // securityLevel 'strict' já sanitiza
      setTimeout(() => this.prepararAnimacao(), 30);   // depois de o SVG entrar no DOM
    } catch {
      this.erro.set(true);
    }
  }
}
