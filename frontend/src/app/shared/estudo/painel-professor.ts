import { Component, ElementRef, computed, effect, input, output, signal, viewChild } from '@angular/core';
import { Duvida, ModoDuvida } from '../../core/api/modelos';
import { Markdown } from '../blocos/renderizadores';
import { EstadoEstudo } from './estado-estudo';

const ROTULO_MODO: Record<ModoDuvida, string> = {
  pergunta: '',
  simples: 'Explique de um jeito mais simples',
  exemplo: 'Dê um exemplo',
  analogia: 'Explique com uma analogia',
};

/**
 * Painel lateral do professor (PRODUTO.md §6.2): a conversa desta aula, o campo de dúvida e as dúvidas que restam.
 * Fica ao lado do texto, sem cobrir a leitura no desktop; no celular ocupa a tela.
 */
@Component({
  selector: 'app-painel-professor',
  imports: [Markdown],
  template: `
    <aside class="painel" [class.fechando]="fechando()" role="complementary" aria-label="Professor">
      <header class="topo">
        <div>
          <h2>Professor</h2>
          <p class="sub">
            @if (estudo().restantes(); as r) { {{ r === 1 ? '1 dúvida' : r + ' dúvidas' }} hoje }
            @else if (estudo().restantes() === 0) { Suas dúvidas de hoje acabaram }
            @else { Tire suas dúvidas sobre esta aula }
          </p>
        </div>
        <button type="button" class="fechar" aria-label="Fechar professor" (click)="fechar.emit()">✕</button>
      </header>

      <div class="conversa" #conversa>
        @if (estudo().duvidas().length === 0 && !estudo().pensando()) {
          <div class="vazio aparecer">
            <p>Pergunte qualquer coisa sobre esta aula.</p>
            <p class="dica">Dica: selecione um trecho do texto para perguntar sobre ele ou pedir outra explicação.</p>
          </div>
        }
        @for (d of estudo().duvidas(); track d.id) {
          <div class="troca surgir">
            <div class="aluno">
              @if (d.trecho) { <blockquote>{{ d.trecho }}</blockquote> }
              <p>{{ d.modo === 'pergunta' ? d.pergunta : rotulo(d) }}</p>
            </div>
            <div class="resposta">
              <app-markdown [texto]="d.resposta" />
              <button type="button" class="guardar" [class.guardada]="d.guardada" (click)="estudo().alternarGuardada(d)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
                {{ d.guardada ? 'Guardada no caderno' : 'Guardar no caderno' }}
              </button>
            </div>
          </div>
        }
        @if (estudo().pensando()) {
          <div class="pensando aparecer" aria-live="polite"><span></span><span></span><span></span> O professor está escrevendo</div>
        }
        @if (estudo().erroProfessor(); as erro) { <p class="erro aparecer">{{ erro }}</p> }
      </div>

      <form class="envio" (submit)="$event.preventDefault(); enviar()">
        @if (trecho(); as t) {
          <div class="anexo aparecer">
            <span>Sobre: “{{ t }}”</span>
            <button type="button" aria-label="Remover trecho" (click)="removerTrecho.emit()">✕</button>
          </div>
        }
        <div class="linha">
          <textarea
            #campo
            class="campo"
            rows="2"
            maxlength="600"
            [placeholder]="esgotado() ? 'O professor volta amanhã' : 'Escreva sua dúvida...'"
            [disabled]="esgotado()"
            [value]="texto()"
            (input)="texto.set($any($event.target).value)"
            (keydown.enter)="aoEnter($any($event))"
          ></textarea>
          <button type="submit" class="botao botao-acao enviar" [disabled]="!podeEnviar()" aria-label="Enviar dúvida">↑</button>
        </div>
      </form>
    </aside>
  `,
  styles: `
    :host { position: fixed; z-index: 70; top: 0; right: 0; bottom: 0; width: min(420px, 100vw); pointer-events: none; }
    .painel {
      pointer-events: auto;
      display: grid;
      grid-template-rows: auto 1fr auto;
      height: 100%;
      border-left: 1px solid var(--cor-borda);
      background: var(--cor-superficie);
      box-shadow: var(--sombra-destaque-hover);
      animation: entrar var(--duracao-padrao) var(--curva-saida, ease-out) both;
    }
    .painel.fechando { animation: sair var(--duracao-padrao) ease-in both; }
    @keyframes entrar { from { opacity: 0; transform: translateX(24px); } }
    @keyframes sair { to { opacity: 0; transform: translateX(24px); } }

    .topo { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--esp-3); padding: var(--esp-5) var(--esp-5) var(--esp-3); border-bottom: 1px solid var(--cor-borda); }
    h2 { font-size: var(--texto-lg); }
    .sub { margin-top: 2px; font-size: var(--texto-xs); color: var(--cor-texto-suave); }
    .fechar { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: var(--raio-sm); background: none; color: var(--cor-texto-suave); cursor: pointer; transition: background-color var(--duracao-rapida); }
    .fechar:hover { background: var(--cor-superficie-3); color: var(--cor-texto); }

    .conversa { display: flex; flex-direction: column; gap: var(--esp-5); min-height: 0; overflow-y: auto; padding: var(--esp-5); overscroll-behavior: contain; }
    .vazio { display: grid; gap: var(--esp-2); margin: auto 0; text-align: center; font-size: var(--texto-sm); color: var(--cor-texto-2); }
    .vazio .dica { font-size: var(--texto-xs); color: var(--cor-texto-suave); }

    .troca { display: grid; gap: var(--esp-3); }
    .aluno { justify-self: end; display: grid; gap: var(--esp-2); max-width: 88%; padding: var(--esp-3) var(--esp-4); border-radius: var(--raio-lg) var(--raio-lg) 4px var(--raio-lg); background: var(--cor-acao-fundo); color: var(--cor-acao-texto); font-size: var(--texto-sm); }
    .aluno p { margin: 0; }
    blockquote { margin: 0; padding-left: var(--esp-2); border-left: 2px solid var(--cor-acao-borda); font-size: var(--texto-xs); opacity: 0.85; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .resposta { display: grid; gap: var(--esp-2); font-size: var(--texto-sm); line-height: 1.65; color: var(--cor-texto-2); }
    .resposta ::ng-deep .markdown { display: grid; gap: var(--esp-2); }
    .resposta ::ng-deep .markdown :is(p, ul, ol) { margin: 0; }
    .resposta ::ng-deep .markdown :is(ul, ol) { padding-left: var(--esp-5); }
    .resposta ::ng-deep .markdown strong { color: var(--cor-texto); }
    .guardar { justify-self: start; display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; margin-left: -8px; border: 0; border-radius: var(--raio-sm); background: none; color: var(--cor-texto-fraco); font: inherit; font-size: var(--texto-xs); cursor: pointer; transition: color var(--duracao-rapida), background-color var(--duracao-rapida); }
    .guardar:hover { background: var(--cor-superficie-2); color: var(--cor-texto-2); }
    .guardar svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; transition: fill var(--duracao-rapida); }
    .guardar.guardada { color: var(--cor-acao-texto); }
    .guardar.guardada svg { fill: currentColor; }

    .pensando { display: flex; align-items: center; gap: 4px; font-size: var(--texto-xs); color: var(--cor-texto-suave); }
    .pensando span { width: 6px; height: 6px; border-radius: 50%; background: var(--cor-acao); animation: pulsar 1.2s ease-in-out infinite; }
    .pensando span:nth-child(2) { animation-delay: 0.2s; }
    .pensando span:nth-child(3) { animation-delay: 0.4s; margin-right: 6px; }
    .erro { font-size: var(--texto-sm); }

    .envio { display: grid; gap: var(--esp-2); padding: var(--esp-3) var(--esp-4) var(--esp-4); border-top: 1px solid var(--cor-borda); }
    .anexo { display: flex; align-items: center; justify-content: space-between; gap: var(--esp-2); padding: 6px 10px; border-radius: var(--raio-md); background: var(--cor-superficie-2); font-size: var(--texto-xs); color: var(--cor-texto-2); }
    .anexo span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .anexo button { flex: none; border: 0; background: none; color: var(--cor-texto-suave); cursor: pointer; }
    .linha { display: flex; align-items: flex-end; gap: var(--esp-2); }
    textarea { flex: 1; min-height: 44px; max-height: 160px; resize: none; font-size: var(--texto-sm); line-height: 1.5; }
    .enviar { flex: none; width: 40px; height: 40px; padding: 0; border-radius: var(--raio-total); font-size: 18px; }
  `,
})
export class PainelProfessor {
  readonly estudo = input.required<EstadoEstudo>();
  /** Trecho da aula anexado à próxima pergunta (vindo da seleção). */
  readonly trecho = input<string | null>(null);
  readonly fechando = input(false);
  readonly fechar = output<void>();
  readonly removerTrecho = output<void>();
  /** Pergunta enviada (o pai limpa o trecho anexado). */
  readonly enviada = output<void>();

  readonly texto = signal('');
  private readonly conversa = viewChild<ElementRef<HTMLElement>>('conversa');
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');

  readonly esgotado = computed(() => this.estudo().restantes() === 0);
  readonly podeEnviar = computed(() => this.texto().trim().length > 0 && !this.esgotado() && !this.estudo().pensando());

  constructor() {
    // A conversa acompanha a última mensagem (resposta nova ou "escrevendo").
    effect(() => {
      this.estudo().duvidas();
      this.estudo().pensando();
      const el = this.conversa()?.nativeElement;
      if (el) requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }));
    });
    // Abriu (ou chegou um trecho novo): foco no campo, pronto para escrever.
    effect(() => {
      this.trecho();
      const campo = this.campo()?.nativeElement;
      if (campo) setTimeout(() => campo.focus({ preventScroll: true }), 50);
    });
  }

  rotulo(d: Duvida): string {
    return ROTULO_MODO[d.modo];
  }

  aoEnter(evento: KeyboardEvent): void {
    if (evento.shiftKey || evento.isComposing) return;
    evento.preventDefault();
    void this.enviar();
  }

  async enviar(): Promise<void> {
    if (!this.podeEnviar()) return;
    const pergunta = this.texto().trim();
    this.escreverNoCampo('');
    const ok = await this.estudo().perguntar('pergunta', this.trecho(), pergunta);
    if (ok) this.enviada.emit();
    else this.escreverNoCampo(pergunta);   // não se perde o que a pessoa escreveu
  }

  /**
   * Muda o campo pelo elemento também: se o sinal vai e volta antes de uma renderização (digitou e apertou Enter
   * em seguida), o binding [value] não enxerga a mudança e o texto ficaria no campo.
   */
  private escreverNoCampo(texto: string): void {
    this.texto.set(texto);
    const campo = this.campo()?.nativeElement;
    if (campo) campo.value = texto;
  }
}
