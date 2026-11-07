import { Component, DestroyRef, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ativarRolagemElastica } from './core/interacao/rolagem-elastica';
import { FundoPadrao } from './shared/ui/fundo-padrao';
import { Notificacao } from './shared/ui/notificacao';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, FundoPadrao, Notificacao],
  template: `
    <app-fundo-padrao />
    <router-outlet />
    <app-notificacao />
  `,
})
export class App {
  constructor() {
    inject(DestroyRef).onDestroy(ativarRolagemElastica());
  }
}
