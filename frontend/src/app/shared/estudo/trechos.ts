/**
 * Localiza trechos de texto dentro dos blocos de uma aula (cada bloco tem o atributo data-bloco).
 * Um trecho é guardado como (bloco, texto, ocorrência): sobrevive a re-renderizações, mudanças de tema e de layout,
 * porque não depende da estrutura do HTML, só do texto do bloco.
 */

export interface TrechoSelecionado {
  bloco: number;
  trecho: string;
  ocorrencia: number;
}

/** Nós de texto de um elemento, na ordem do documento. */
function nosDeTexto(raiz: Node): Text[] {
  const nos: Text[] = [];
  const caminhante = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let no = caminhante.nextNode(); no; no = caminhante.nextNode()) nos.push(no as Text);
  return nos;
}

/** Quantas vezes `agulha` aparece em `texto` (sem sobreposição). */
function contar(texto: string, agulha: string): number {
  let n = 0;
  for (let i = texto.indexOf(agulha); i >= 0; i = texto.indexOf(agulha, i + agulha.length)) n++;
  return n;
}

/** O bloco (elemento com data-bloco) que contém o nó, dentro do container. */
export function blocoDe(no: Node | null, container: HTMLElement): HTMLElement | null {
  const elemento = no instanceof Element ? no : no?.parentElement ?? null;
  const bloco = elemento?.closest<HTMLElement>('[data-bloco]') ?? null;
  return bloco && container.contains(bloco) ? bloco : null;
}

/**
 * Converte a seleção do usuário num trecho guardável. Devolve null se a seleção estiver vazia, fora do container
 * ou atravessar mais de um bloco (uma marcação vive dentro de um bloco só).
 */
export function trechoDaSelecao(intervalo: Range, container: HTMLElement): TrechoSelecionado | null {
  const bloco = blocoDe(intervalo.startContainer, container);
  if (!bloco || bloco !== blocoDe(intervalo.endContainer, container)) return null;

  const bruto = intervalo.toString();
  const trecho = bruto.trim();
  if (trecho.length < 2) return null;

  // Texto do bloco até o início da seleção (mais os espaços que o trim tirou do começo).
  const antes = document.createRange();
  antes.setStart(bloco, 0);
  antes.setEnd(intervalo.startContainer, intervalo.startOffset);
  const prefixo = antes.toString() + bruto.slice(0, bruto.length - bruto.trimStart().length);
  // Ocorrências que começam antes da seleção = quantas vezes o trecho aparece no prefixo estendido até o início dela.
  const ocorrencia = contar(prefixo + trecho.slice(0, -1), trecho);

  return { bloco: Number(bloco.dataset['bloco']), trecho, ocorrencia };
}

/** Recria o Range de um trecho guardado. Null se o texto não existe mais (ex.: a aula foi reescrita). */
export function intervaloDoTrecho(container: HTMLElement, alvo: TrechoSelecionado): Range | null {
  const bloco = container.querySelector<HTMLElement>(`[data-bloco="${alvo.bloco}"]`);
  if (!bloco || !alvo.trecho) return null;

  const nos = nosDeTexto(bloco);
  const texto = nos.map((n) => n.data).join('');
  let inicio = -1;
  for (let i = 0, achado = texto.indexOf(alvo.trecho); achado >= 0; i++, achado = texto.indexOf(alvo.trecho, achado + alvo.trecho.length)) {
    if (i === alvo.ocorrencia) { inicio = achado; break; }
  }
  if (inicio < 0) inicio = texto.indexOf(alvo.trecho);   // a ocorrência mudou: fica com a primeira
  if (inicio < 0) return null;

  const fim = inicio + alvo.trecho.length;
  const intervalo = document.createRange();
  let posicao = 0;
  let comecou = false;
  for (const no of nos) {
    const proxima = posicao + no.data.length;
    if (!comecou && inicio < proxima) { intervalo.setStart(no, inicio - posicao); comecou = true; }
    if (comecou && fim <= proxima) { intervalo.setEnd(no, fim - posicao); return intervalo; }
    posicao = proxima;
  }
  return null;
}
