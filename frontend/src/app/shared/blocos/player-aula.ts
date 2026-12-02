import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CursosApi } from '../../core/api/cursos.api';
import { Aula } from '../../core/api/modelos';
import { LeitorVoz, MarcaAudio, marcasEstimadas, trechosNarrados } from './narracao';

type Estado = 'parado' | 'preparando' | 'tocando' | 'pausado';

/**
 * Áudio da aula: usa o arquivo gerado pelo Kokoro (servidor). Enquanto ele é gerado, mostra "preparando";
 * se o Kokoro estiver indisponível, cai para a voz do navegador para o aluno não ficar sem ouvir.
 */
@Injectable({ providedIn: 'root' })
export class PlayerAula {
  private readonly api = inject(CursosApi);
  private readonly voz = inject(LeitorVoz);
  private audio: HTMLAudioElement | null = null;
  private espera: ReturnType<typeof setTimeout> | undefined;
  private aulaAtual: string | null = null;

  readonly estado = signal<Estado>('parado');
  readonly fonte = signal<'kokoro' | 'navegador' | null>(null);
  readonly velocidade = signal(1);
  /** Bloco sendo lido agora (índice em aula.conteudo.blocos); null quando nenhum. A tela desfoca os demais. */
  readonly blocoAtual = signal<number | null>(null);
  readonly rotulo = computed(() => ({ parado: 'Ouvir', preparando: 'Preparando áudio…', tocando: 'Pausar', pausado: 'Continuar' })[this.estado()]);
  /** Símbolo do botão ouvir em cada estado ("preparando" mostra o indicador de carregamento). */
  readonly icone = computed(() => ({ parado: 'ouvir', preparando: 'ouvir', tocando: 'pausar', pausado: 'continuar' } as const)[this.estado()]);

  constructor() {
    // A voz do navegador terminou de ler: volta ao estado parado (e tira o foco do último bloco).
    effect(() => {
      if (!this.voz.falando() && this.fonte() === 'navegador' && this.estado() === 'tocando') this.parar();
    });
  }

  /** Botão único: ouvir → pausar → continuar. */
  alternar(aula: Aula): void {
    switch (this.estado()) {
      case 'parado': void this.iniciar(aula); break;
      case 'tocando': this.pausar(); break;
      case 'pausado': this.continuar(aula); break;
      case 'preparando': this.parar(); break;
    }
  }

  definirVelocidade(valor: number): void {
    this.velocidade.set(valor);
    if (this.audio) this.audio.playbackRate = valor;
  }

  parar(): void {
    clearTimeout(this.espera);
    if (this.audio) {
      // pause() ainda dispara um último "timeupdate": sem desligar os eventos, ele recolocaria o foco num bloco.
      this.audio.ontimeupdate = null;
      this.audio.onended = null;
      this.audio.pause();
    }
    this.audio = null;
    this.voz.parar();
    this.aulaAtual = null;
    this.blocoAtual.set(null);
    this.estado.set('parado');
    this.fonte.set(null);
  }

  private async iniciar(aula: Aula): Promise<void> {
    this.parar();
    this.aulaAtual = aula.id;
    if (aula.audioUrl) return this.tocarArquivo(aula, aula.audioUrl, aula.audioMarcas);

    this.estado.set('preparando');
    await this.aguardarAudio(aula, Date.now());
  }

  private async aguardarAudio(aula: Aula, inicio: number): Promise<void> {
    if (this.aulaAtual !== aula.id) return;
    try {
      const resposta = await this.api.audio(aula.id);
      if (this.aulaAtual !== aula.id) return;
      if (resposta.status === 'pronto' && resposta.url) return this.tocarArquivo(aula, resposta.url, resposta.marcas ?? null);
      // Kokoro fora do ar ou demorando demais (3 min): voz do navegador.
      if (resposta.status === 'falhou' || Date.now() - inicio > 180_000) return this.tocarNavegador(aula);
      this.espera = setTimeout(() => this.aguardarAudio(aula, inicio), 2000);
    } catch {
      this.tocarNavegador(aula);
    }
  }

  private tocarArquivo(aula: Aula, url: string, marcasServidor: MarcaAudio[] | null): void {
    const audio = new Audio(url);
    this.audio = audio;
    this.audio.playbackRate = this.velocidade();
    let marcas = marcasServidor;
    audio.ontimeupdate = () => {
      if (this.audio !== audio) return;   // áudio de uma narração já interrompida
      if (!marcas && aula.conteudo && Number.isFinite(audio.duration)) marcas = marcasEstimadas(aula.titulo, aula.conteudo.blocos, audio.duration);
      if (!marcas) return;
      let atual: MarcaAudio | undefined;
      for (const m of marcas) { if (m.inicio <= audio.currentTime + 0.05) atual = m; else break; }
      this.blocoAtual.set(atual && atual.bloco >= 0 ? atual.bloco : null);
    };
    this.audio.onended = () => this.parar();
    this.fonte.set('kokoro');
    this.estado.set('tocando');
    void this.audio.play().catch(() => this.parar());
  }

  private tocarNavegador(aula: Aula): void {
    if (!this.voz.disponivel || !aula.conteudo) return this.parar();
    this.fonte.set('navegador');
    this.estado.set('tocando');
    this.voz.ler(trechosNarrados(aula.titulo, aula.conteudo.blocos), this.velocidade(), (bloco) => {
      if (this.fonte() === 'navegador') this.blocoAtual.set(bloco >= 0 ? bloco : null);
    });
  }

  /** Pausa a narração, se estiver tocando (ex.: o aluno tocou para ouvir uma palavra). "Continuar" retoma dali. */
  pausar(): void {
    if (this.estado() !== 'tocando') return;
    if (this.audio) this.audio.pause();
    else speechSynthesis.pause();
    this.estado.set('pausado');
  }

  private continuar(aula: Aula): void {
    if (this.audio) void this.audio.play();
    else if (this.fonte() === 'navegador') speechSynthesis.resume();
    else return void this.iniciar(aula);
    this.estado.set('tocando');
  }
}
