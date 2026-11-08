import { Component, ElementRef, effect, inject, input, signal } from '@angular/core';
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
    <figure>
      <button type="button" class="alternar" [attr.aria-label]="expandida() ? 'Recolher imagem' : 'Expandir imagem'" (click)="expandida.set(!expandida())">
        <img [src]="url()" [alt]="alt()" loading="lazy" [class.expandida]="expandida()" />
      </button>
      @if (legenda()) { <figcaption>{{ legenda() }}</figcaption> }
    </figure>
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
  `,
})
export class ImagemAula {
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
      <div class="svg" [innerHTML]="svg()"></div>
    }
  `,
  styles: `
    .svg { display: flex; justify-content: center; overflow-x: auto; }
    .svg ::ng-deep svg { max-width: 100%; height: auto; }
    .fallback { white-space: pre-wrap; font-size: var(--texto-sm); color: var(--cor-texto-suave); }
  `,
})
export class Diagrama {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly codigo = input.required<string>();
  readonly svg = signal<SafeHtml>('');
  readonly erro = signal(false);
  private ultimoCodigo: string | null = null;

  constructor() {
    effect(() => void this.renderizar(this.codigo()));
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
    } catch {
      this.erro.set(true);
    }
  }
}
