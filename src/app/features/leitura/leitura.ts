import { Component, DestroyRef, ElementRef, HostListener, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CursosApi } from '../../core/api/cursos.api';
import { Blocos } from '../../shared/blocos/blocos';
import { PlayerAula } from '../../shared/blocos/player-aula';
import { FerramentasEstudo } from '../../shared/estudo/ferramentas-estudo';
import { Icone } from '../../shared/ui/icone';
import { EstadoAula } from '../aula/estado-aula';

const VELOCIDADES = [0.8, 1, 1.25, 1.5];

/**
 * Modo leitura (leitor do original): tela branca sem distrações, texto ampliado.
 * Abre em tela cheia e mostra só o texto. Atalhos: Espaço ouve/pausa, F alterna tela cheia, Esc sai. Selecionar um trecho abre as ferramentas de estudo.
 */
@Component({
  selector: 'app-leitura',
  imports: [RouterLink, Blocos, FerramentasEstudo, Icone],
  templateUrl: './leitura.html',
  styleUrl: './leitura.css',
})
export class Leitura {
  private readonly router = inject(Router);
  protected readonly player = inject(PlayerAula);

  readonly id = input.required<string>();
  readonly aulaId = input.required<string>();

  readonly estado = new EstadoAula(inject(CursosApi));
  readonly telaCheia = signal(Boolean(document.fullscreenElement));   // pode já ter sido pedida no clique da aula
  readonly visivel = signal(false);

  readonly texto = viewChild<ElementRef<HTMLElement>>('texto');
  readonly ferramentas = viewChild(FerramentasEstudo);
  readonly professorAberto = computed(() => {
    const painel = this.ferramentas()?.painel;
    return !!painel && painel.valor() !== null && !painel.fechando();
  });

  readonly textoAudio = computed(() => ({
    parado: 'Ouvir (espaço)',
    preparando: 'Preparando áudio...',
    tocando: 'Pausar (espaço)',
    pausado: 'Continuar (espaço)',
  })[this.player.estado()]);

  constructor() {
    effect(() => {
      this.player.parar();
      void this.estado.carregar(this.aulaId());
    });
    requestAnimationFrame(() => this.visivel.set(true));

    // Abre em tela cheia (quem chega pelo botão da aula acabou de clicar, então o navegador permite).
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);

    // Em tela cheia, o Esc do navegador só sai da tela cheia (a página nem recebe a tecla). Se a tela cheia acabar
    // sem ter sido pelo F ou pelo botão, foi o Esc: fecha o que estiver aberto (professor, nota) ou volta para a aula.
    const aoMudarTelaCheia = () => {
      const ativa = Boolean(document.fullscreenElement);
      const eraAtiva = this.telaCheia();
      this.telaCheia.set(ativa);
      if (eraAtiva && !ativa && !this.saidaPropria) {
        const ferramentas = this.ferramentas();
        if (ferramentas?.algoAberto()) ferramentas.fecharSobreposicoes();
        else this.sair();
      }
      this.saidaPropria = false;
    };
    document.addEventListener('fullscreenchange', aoMudarTelaCheia);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('fullscreenchange', aoMudarTelaCheia);
      this.estado.destruir();
      this.player.parar();
      if (document.fullscreenElement) {
        this.saidaPropria = true;
        void document.exitFullscreen();
      }
    });
  }

  @HostListener('document:keydown', ['$event'])
  aoTeclar(evento: KeyboardEvent): void {
    if (evento.defaultPrevented) return;   // as ferramentas de estudo já trataram (ex.: Esc fechou o professor)
    if (evento.target instanceof HTMLInputElement || evento.target instanceof HTMLTextAreaElement) return;
    if (evento.code === 'Space') {
      evento.preventDefault();
      this.ouvir();
    } else if (evento.key === 'f' || evento.key === 'F') {
      this.alternarTelaCheia();
    } else if (evento.key === 'Escape' && !document.fullscreenElement) {
      evento.preventDefault();   // já volta para a aula; o atalho global não deve subir mais um nível
      this.sair();
    }
  }

  sair(): void {
    void this.router.navigate(['/curso', this.id(), 'aula', this.aulaId()]);
  }

  ouvir(): void {
    const aula = this.estado.aula();
    if (aula?.status === 'pronta') this.player.alternar(aula);
  }

  alternarVelocidade(): void {
    const atual = this.player.velocidade();
    this.player.definirVelocidade(VELOCIDADES[(VELOCIDADES.indexOf(atual) + 1) % VELOCIDADES.length]);
  }

  alternarTelaCheia(): void {
    if (document.fullscreenElement) {
      this.saidaPropria = true;
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }

  /** A tela cheia foi fechada por nós (F ou botão), não pelo Esc. */
  private saidaPropria = false;
}
