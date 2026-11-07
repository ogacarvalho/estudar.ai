import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FundoPadrao } from './shared/ui/fundo-padrao';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, FundoPadrao],
  template: `
    <app-fundo-padrao />
    <router-outlet />
  `,
})
export class App {}
