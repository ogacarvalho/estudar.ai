import { intervaloDoTrecho, trechoDaSelecao } from './trechos';

function montar(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  return container;
}

/** Seleciona a n-ésima ocorrência (0 = primeira) de `texto` dentro do bloco. */
function selecionar(container: HTMLElement, bloco: number, texto: string, n = 0): Range {
  const intervalo = intervaloDoTrecho(container, { bloco, trecho: texto, ocorrencia: n });
  if (!intervalo) throw new Error('texto não encontrado');
  return intervalo;
}

describe('trechos', () => {
  it('guarda bloco, texto e ocorrência de uma seleção', () => {
    const c = montar('<div data-bloco="0"><p>Juros sobre juros.</p></div><div data-bloco="1"><p>Os <strong>juros</strong> crescem; juros rendem.</p></div>');
    const trecho = trechoDaSelecao(selecionar(c, 1, 'juros', 1), c);
    expect(trecho).toEqual({ bloco: 1, trecho: 'juros', ocorrencia: 1 });
  });

  it('recria o intervalo atravessando marcações do HTML', () => {
    const c = montar('<div data-bloco="2"><p>Um <strong>pão</strong> de queijo</p></div>');
    const intervalo = intervaloDoTrecho(c, { bloco: 2, trecho: 'pão de', ocorrencia: 0 });
    expect(intervalo?.toString()).toBe('pão de');
  });

  it('recusa seleção que atravessa dois blocos', () => {
    const c = montar('<div data-bloco="0"><p>Primeiro</p></div><div data-bloco="1"><p>Segundo</p></div>');
    const intervalo = document.createRange();
    intervalo.setStart(c.querySelector('[data-bloco="0"] p')!.firstChild!, 2);
    intervalo.setEnd(c.querySelector('[data-bloco="1"] p')!.firstChild!, 3);
    expect(trechoDaSelecao(intervalo, c)).toBeNull();
  });

  it('devolve null quando o texto não existe mais', () => {
    const c = montar('<div data-bloco="0"><p>Texto novo</p></div>');
    expect(intervaloDoTrecho(c, { bloco: 0, trecho: 'texto antigo', ocorrencia: 0 })).toBeNull();
  });
});
