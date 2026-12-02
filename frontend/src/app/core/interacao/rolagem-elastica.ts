/**
 * Rolagem elástica: ao chegar no topo ou no fim e continuar rolando (roda do mouse / trackpad),
 * o conteúdo "estica" um pouco na direção do gesto e volta com uma mola suave (como no macOS/iOS).
 *
 * Só age na rolagem principal da página (ou na tela de leitura, que tem rolagem própria). Listas internas
 * roláveis, o menu lateral e os modais ficam de fora. Toque não é tratado: celulares já têm o efeito nativo.
 */
const ESTICADA_MAXIMA = 56;      // px: quanto o conteúdo anda no máximo
const RESISTENCIA = 260;         // quanto maior, mais "duro" de esticar
const SOLTAR_APOS = 90;          // ms sem eventos de rolagem = gesto terminou
const MOLA = 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)';   // mesma curva de --curva-padrao

export function ativarRolagemElastica(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)');

  let alvo: HTMLElement | null = null;
  let acumulado = 0;               // deslocamento "bruto" do gesto (positivo = puxando para baixo, no topo)
  let soltar: ReturnType<typeof setTimeout> | undefined;
  let limpar: ReturnType<typeof setTimeout> | undefined;

  const aplicar = () => {
    if (!alvo) return;
    const sinal = Math.sign(acumulado);
    const deslocamento = sinal * ESTICADA_MAXIMA * (1 - Math.exp(-Math.abs(acumulado) / RESISTENCIA));
    alvo.style.transition = 'none';
    alvo.style.transform = `translate3d(0, ${deslocamento.toFixed(2)}px, 0)`;
  };

  const voltar = () => {
    clearTimeout(soltar);
    if (!alvo) return;
    const elemento = alvo;
    acumulado = 0;
    alvo = null;
    elemento.style.transition = MOLA;
    elemento.style.transform = 'translate3d(0, 0, 0)';
    clearTimeout(limpar);
    // Devolve o elemento às próprias regras de CSS (transições e transform das classes) depois da mola.
    limpar = setTimeout(() => {
      if (elemento === alvo) return;
      elemento.style.removeProperty('transition');
      elemento.style.removeProperty('transform');
    }, 560);
  };

  const aoRolar = (evento: WheelEvent) => {
    if (reduzido.matches || evento.ctrlKey || Math.abs(evento.deltaX) > Math.abs(evento.deltaY)) return;
    const origem = evento.target instanceof Element ? evento.target : null;
    if (!origem || origem.closest('app-modal, .painel, .veu, .alca, app-notificacao')) return;

    const area = areaDeRolagem(origem);
    if (!area) return;

    const delta = evento.deltaY * (evento.deltaMode === 1 ? 16 : evento.deltaMode === 2 ? window.innerHeight : 1);
    const { container, conteudo } = area;
    const noTopo = container.scrollTop <= 0;
    const noFim = container.scrollTop + container.clientHeight >= container.scrollHeight - 1;
    const empurrando = (delta < 0 && noTopo) || (delta > 0 && noFim);

    // Gesto no sentido contrário com o conteúdo esticado: solta na hora e deixa a rolagem normal seguir.
    if (!empurrando || (acumulado !== 0 && Math.sign(-delta) !== Math.sign(acumulado))) {
      if (alvo) voltar();
      return;
    }

    if (alvo && alvo !== conteudo) voltar();
    clearTimeout(limpar);
    alvo = conteudo;
    acumulado += -delta;
    aplicar();
    clearTimeout(soltar);
    soltar = setTimeout(voltar, SOLTAR_APOS);
  };

  window.addEventListener('wheel', aoRolar, { passive: true });
  return () => {
    window.removeEventListener('wheel', aoRolar);
    voltar();
  };
}

/** Rolagem principal (documento → .pagina) ou a da tela de leitura (→ .coluna). Listas internas não contam. */
function areaDeRolagem(origem: Element): { container: HTMLElement; conteudo: HTMLElement } | null {
  for (let el: Element | null = origem; el && el !== document.body; el = el.parentElement) {
    if (el.classList.contains('tela-leitura')) {
      const coluna = el.querySelector<HTMLElement>('.coluna');
      return coluna ? { container: el as HTMLElement, conteudo: coluna } : null;
    }
    const estilo = getComputedStyle(el);
    if (/(auto|scroll)/.test(estilo.overflowY) && el.scrollHeight > el.clientHeight) return null;
  }
  const pagina = document.querySelector<HTMLElement>('.pagina');
  const container = document.scrollingElement as HTMLElement | null;
  return pagina && container ? { container, conteudo: pagina } : null;
}
