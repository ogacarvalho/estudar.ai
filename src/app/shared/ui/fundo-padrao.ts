import { Component, inject } from '@angular/core';
import { TemaService } from '../../core/tema/tema.service';

/**
 * Padrão de fundo do original (ThemeBackgroundLayer): imagem repetida, desfocada e suavizada,
 * fixa atrás de todo o conteúdo. Liga/desliga pela chave "Tema de fundo" da aba Cursos.
 */
@Component({
  selector: 'app-fundo-padrao',
  template: `
    <div class="camada" [class.visivel]="tema.fundoVisivel()" aria-hidden="true">
      <div class="padrao"></div>
      <div class="suavizador"></div>
    </div>
  `,
  styles: `
    .camada {
      position: fixed;
      inset: 0;
      z-index: 0;
      pointer-events: none;
      opacity: 0;
      transition: opacity var(--duracao-lenta) ease-out;
    }
    .camada.visivel { opacity: 0.5; }
    .padrao {
      position: absolute;
      inset: 0;
      background-color: #f5f6f8;
      background-image: url('/tema.jpg'), url('/tema.jpg');
      background-repeat: repeat, repeat;
      background-size: 1065px 600px, 1065px 600px;
      background-position: 0 0, 532px 300px;
      opacity: 0.5;
      filter: blur(5px);
      transform: scale(1.02);
    }
    .suavizador {
      position: absolute;
      inset: 0;
      background: rgba(255, 255, 255, 0.54);
      backdrop-filter: blur(2px) saturate(0.98);
    }
  `,
})
export class FundoPadrao {
  protected readonly tema = inject(TemaService);
}
