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

let contadorDiagramas = 0;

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
        themeVariables: escuro
          ? { primaryColor: '#232327', primaryTextColor: '#f4f4f5', primaryBorderColor: '#10b981', lineColor: '#a1a1aa', background: '#18181b' }
          : { primaryColor: '#ffffff', primaryTextColor: '#18181b', primaryBorderColor: '#10b981', lineColor: '#6b7280', background: '#f7f9fa' },
      });
      const { svg } = await mermaid.render(`diagrama-${++contadorDiagramas}`, codigo);
      this.svg.set(this.sanitizer.bypassSecurityTrustHtml(svg));   // securityLevel 'strict' já sanitiza
    } catch {
      this.erro.set(true);
    }
  }
}
