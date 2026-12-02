import { Component, inject, input, output, signal } from '@angular/core';
import { CursosApi } from '../../core/api/cursos.api';
import { mensagensDeErro } from '../../core/api/erros';
import { Voz } from '../../core/api/modelos';
import { Ouvir } from '../../shared/blocos/ouvir';
import { Modal } from '../../shared/ui/modal';

/**
 * Voz da narração do curso (Gerenciar → Voz da narração). Cada voz tem uma amostra com a mesma frase, para comparar o
 * tom. Só aparece antes de o curso começar: depois do primeiro áudio, todas as aulas seguem com a mesma voz.
 */
@Component({
  selector: 'app-escolher-voz',
  imports: [Modal, Ouvir],
  template: `
    <app-modal titulo="Voz da narração" (fechar)="fechar.emit()">
      <p class="texto-suave">Quem lê as aulas para você. Ouça cada uma e escolha a que soa melhor. Dá para trocar até o curso começar; depois, todas as aulas seguem com a mesma voz.</p>
      @if (vozes(); as lista) {
        <div class="vozes" role="radiogroup" aria-label="Vozes">
          @for (v of lista; track v.id) {
            <div class="voz" role="radio" tabindex="0" [class.escolhida]="selecionada() === v.id" [attr.aria-checked]="selecionada() === v.id"
                 (click)="selecionada.set(v.id)" (keydown.enter)="selecionada.set(v.id)" (keydown.space)="$event.preventDefault(); selecionada.set(v.id)">
              <span class="marca" aria-hidden="true"></span>
              <span class="texto">
                <strong>{{ v.nome }}</strong>
                <span class="texto-suave">{{ v.descricao }}@if (v.padrao) { • padrão }</span>
              </span>
              <app-ouvir [url]="v.amostraUrl" [texto]="'a voz ' + v.nome" />
            </div>
          }
        </div>
      } @else if (!erro()) {
        <p class="texto-suave"><span class="carregando"></span> Carregando vozes...</p>
      }
      @if (erro(); as mensagem) { <p class="erro">{{ mensagem }}</p> }
      <div class="botoes">
        <button class="botao botao-neutro botao-md" type="button" (click)="fechar.emit()">Cancelar</button>
        <button class="botao botao-acao botao-md" type="button" [disabled]="salvando() || !selecionada()" (click)="salvar()">
          @if (salvando()) { <span class="carregando"></span> }
          Usar esta voz
        </button>
      </div>
    </app-modal>
  `,
  styles: `
    .vozes { display: grid; gap: var(--esp-2); }
    .voz {
      display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: var(--esp-3);
      padding: var(--esp-3) var(--esp-4); border: 1px solid var(--cor-borda); border-radius: var(--raio-lg); cursor: pointer;
      transition: border-color var(--duracao-rapida) var(--curva-padrao), background var(--duracao-rapida) var(--curva-padrao);
    }
    .voz:hover { background: color-mix(in srgb, var(--cor-texto) 4%, transparent); }
    .voz:focus-visible { outline: 2px solid var(--cor-acao); outline-offset: 2px; }
    .voz.escolhida { border-color: var(--cor-acao); background: color-mix(in srgb, var(--cor-acao) 7%, transparent); }
    .texto { display: grid; gap: 2px; }
    .texto .texto-suave { font-size: var(--texto-sm); }
    /* Marca de rádio: o miolo verde cresce ao escolher. */
    .marca {
      width: 18px; height: 18px; border-radius: var(--raio-total); border: 1.5px solid var(--cor-borda-forte);
      transition: border-color var(--duracao-rapida) var(--curva-padrao), box-shadow var(--duracao-padrao) var(--curva-padrao);
    }
    .escolhida .marca { border-color: var(--cor-acao); box-shadow: inset 0 0 0 3px var(--cor-superficie), inset 0 0 0 9px var(--cor-acao); }
    .botoes { display: flex; justify-content: flex-end; gap: var(--esp-2); margin-top: var(--esp-2); }
  `,
})
export class EscolherVoz {
  private readonly api = inject(CursosApi);
  readonly cursoId = input.required<string>();
  readonly vozAtual = input<string | null>(null);
  readonly fechar = output<void>();
  readonly escolhida = output<void>();

  readonly vozes = signal<Voz[] | null>(null);
  readonly selecionada = signal<string | null>(null);
  readonly erro = signal<string | null>(null);
  readonly salvando = signal(false);

  constructor() {
    void this.carregar();
  }

  private async carregar(): Promise<void> {
    try {
      const vozes = await this.api.vozes();
      this.vozes.set(vozes);
      this.selecionada.set(this.vozAtual() ?? vozes.find((v) => v.padrao)?.id ?? vozes[0]?.id ?? null);
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    }
  }

  async salvar(): Promise<void> {
    const voz = this.selecionada();
    if (!voz) return;
    this.salvando.set(true);
    this.erro.set(null);
    try {
      await this.api.escolherVoz(this.cursoId(), voz);
      this.escolhida.emit();
    } catch (e) {
      this.erro.set(mensagensDeErro(e)[0]);
    } finally {
      this.salvando.set(false);
    }
  }
}
