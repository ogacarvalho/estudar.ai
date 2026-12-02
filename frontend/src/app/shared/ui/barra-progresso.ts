import { Component, input } from '@angular/core';

@Component({
  selector: 'app-barra-progresso',
  template: `
    <div class="trilho" role="progressbar" [attr.aria-valuenow]="valor()" aria-valuemin="0" aria-valuemax="100">
      <div class="preenchimento" [style.width.%]="valor()"></div>
    </div>
  `,
  styles: `
    .trilho {
      height: 6px;
      border-radius: var(--raio-total);
      background: var(--cor-borda);
      overflow: hidden;
    }
    .preenchimento {
      height: 100%;
      border-radius: inherit;
      background: var(--cor-acao);
      transition: width var(--duracao-lenta) var(--curva-padrao);
    }
  `,
})
export class BarraProgresso {
  readonly valor = input(0);
}
