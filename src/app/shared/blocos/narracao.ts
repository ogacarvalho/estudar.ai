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
  return blocos.flatMap((b): string[] => {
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
      case 'vocabulario': return b.itens.map((i) => `${i.termo}: ${i.traducao}.`);
      case 'dialogo': return b.falas.map((f) => `${f.personagem}: ${f.texto}`);
      case 'dica': return [`Dica: ${textoPuro(b.texto)}`];
      case 'alerta': return [`Atenção: ${textoPuro(b.texto)}`];
      case 'diagrama': return [b.legenda];
      case 'imagem': return [b.legenda];
      case 'resumo': return [`Resumo: ${b.pontos.join('. ')}`];
      case 'checklist': return [`Checklist: ${b.itens.join('; ')}.`];
    }
  }).filter((t) => t.length > 0);
}

/**
 * Leitura em voz alta com a voz do navegador (Web Speech API).
 * Provisório: será substituído pelo áudio do Kokoro na fase de áudio.
 */
@Injectable({ providedIn: 'root' })
export class LeitorVoz {
  readonly falando = signal(false);
  readonly disponivel = typeof window !== 'undefined' && 'speechSynthesis' in window;

  ler(trechos: string[], velocidade = 1): void {
    if (!this.disponivel) return;
    this.parar();
    const voz = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('pt-br'))
      ?? speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('pt'));

    trechos.forEach((texto, i) => {
      const fala = new SpeechSynthesisUtterance(texto);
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
