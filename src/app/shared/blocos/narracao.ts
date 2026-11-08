import { Injectable, signal } from '@angular/core';
import { Bloco } from '../../core/api/modelos';

/** Remove marcações de markdown para leitura em voz alta. */
function textoPuro(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#>]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Texto narrado de cada bloco (mesma regra da coluna "Narração" em docs/GERACAO.md §6). */
export function textoNarracao(blocos: Bloco[]): string[] {
  return narracaoPorBloco(blocos).flat();
}

/** Trechos narrados de cada bloco, na mesma ordem dos blocos (para saber qual bloco está sendo lido). */
export function narracaoPorBloco(blocos: Bloco[]): string[][] {
  return blocos.map((b): string[] => {
    switch (b.tipo) {
      case 'texto': return [textoPuro(b.markdown)];
      case 'passo_a_passo': return [...(b.titulo ? [b.titulo] : []), ...b.passos.map((p, i) => `Passo ${i + 1}: ${p.titulo}. ${textoPuro(p.descricao)}`)];
      case 'lista_materiais': return [`${b.titulo}: ${b.itens.map((i) => [i.quantidade, i.nome].filter(Boolean).join(' de ')).join('; ')}.`];
      case 'codigo': return [`${textoPuro(b.explicacao)} O código está na tela.`];
      case 'formula': return [`${b.leitura}. ${textoPuro(b.explicacao)}`];
      case 'exemplo_resolvido': return [`Exemplo: ${b.enunciado}`, ...b.passos.map(textoPuro), `Resposta: ${b.resposta}`];
      case 'exercicio': return [`Exercício: ${b.enunciado}`];
      case 'tabela': return [`Tabela na tela${b.titulo ? `: ${b.titulo}` : ''}.`];
      case 'atalhos': return ['Os atalhos desta aula estão na tela.'];
      // Termos estrangeiros pela "leitura" (escritos para a voz em português), como no servidor (Narracao.cs).
      case 'vocabulario': return b.itens.map((i) => `${i.leitura || i.termo}: ${i.traducao}.`);
      case 'dialogo': return b.falas.flatMap((f) => [`${f.personagem}: ${f.leitura || f.texto}`, ...(f.traducao ? [f.traducao] : [])]);
      case 'dica': return [`Dica: ${textoPuro(b.texto)}`];
      case 'alerta': return [`Atenção: ${textoPuro(b.texto)}`];
      case 'diagrama': return [b.legenda];
      case 'imagem': return [b.legenda];
      case 'resumo': return [`Resumo: ${b.pontos.join('. ')}`, ...(b.gancho ? [b.gancho] : [])];
      case 'pronuncia': return [`Pronúncia: ${b.itens.map((i) => i.leitura || i.palavra).join(', ')}.`];
      case 'checklist': return [`Checklist: ${b.itens.join('; ')}.`];
      case 'calculadora': return [`Calculadora na tela: ${b.titulo}. ${textoPuro(b.explicacao)}`];
      case 'modelo': return [`Modelo para baixar: ${b.titulo}. ${textoPuro(b.descricao)}`];
    }
  }).map((trechos) => trechos.filter((t) => t.length > 0));
}

/** Trecho narrado com o índice do bloco de origem (-1 = título da aula). */
export interface TrechoNarrado { texto: string; bloco: number }

/** Início de cada bloco no áudio (segundos). Vem do servidor; sem ele, é estimado pelo tamanho do texto. */
export interface MarcaAudio { inicio: number; bloco: number }

export function trechosNarrados(titulo: string, blocos: Bloco[]): TrechoNarrado[] {
  return [{ texto: titulo, bloco: -1 }, ...narracaoPorBloco(blocos).flatMap((trechos, bloco) => trechos.map((texto) => ({ texto, bloco })))];
}

/** Estimativa das marcas para áudios antigos (gerados antes das marcas): proporcional ao número de caracteres. */
export function marcasEstimadas(titulo: string, blocos: Bloco[], duracao: number): MarcaAudio[] {
  const trechos = trechosNarrados(titulo, blocos);
  const total = trechos.reduce((soma, t) => soma + t.texto.length + 20, 0);   // +20: pausa entre trechos
  const marcas: MarcaAudio[] = [];
  let acumulado = 0;
  for (const t of trechos) {
    if (marcas.at(-1)?.bloco !== t.bloco) marcas.push({ inicio: (acumulado / total) * duracao, bloco: t.bloco });
    acumulado += t.texto.length + 20;
  }
  return marcas;
}

/**
 * Leitura em voz alta com a voz do navegador (Web Speech API).
 * Provisório: será substituído pelo áudio do Kokoro na fase de áudio.
 */
@Injectable({ providedIn: 'root' })
export class LeitorVoz {
  readonly falando = signal(false);
  readonly disponivel = typeof window !== 'undefined' && 'speechSynthesis' in window;

  ler(trechos: string[] | TrechoNarrado[], velocidade = 1, aoComecarBloco?: (bloco: number) => void): void {
    if (!this.disponivel) return;
    this.parar();
    const voz = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('pt-br'))
      ?? speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('pt'));

    trechos.forEach((trecho, i) => {
      const texto = typeof trecho === 'string' ? trecho : trecho.texto;
      const fala = new SpeechSynthesisUtterance(texto);
      if (typeof trecho !== 'string' && aoComecarBloco) fala.onstart = () => aoComecarBloco(trecho.bloco);
      fala.lang = 'pt-BR';
      fala.rate = velocidade;
      if (voz) fala.voice = voz;
      if (i === trechos.length - 1) fala.onend = () => this.falando.set(false);
      speechSynthesis.speak(fala);
    });
    this.falando.set(true);
  }

  parar(): void {
    if (!this.disponivel) return;
    speechSynthesis.cancel();
    this.falando.set(false);
  }
}
