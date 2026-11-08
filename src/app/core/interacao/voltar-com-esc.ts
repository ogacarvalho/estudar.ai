/**
 * Esc "desfaz" a navegação, subindo um nível por vez até a tela inicial:
 * aula (ou inspeção, ou caderno) → curso → biblioteca → criar curso (ou biblioteca, para quem não gera cursos).
 *
 * Quem tem algo para fechar antes (modal, módulo aberto, menu, modo leitura) trata o Esc primeiro
 * e chama preventDefault(); este atalho só age quando ninguém fez isso.
 */
export function rotaAcima(url: string, inicial: string): string | null {
  const caminho = url.split(/[?#]/)[0].replace(/\/+$/, '');
  const aula = caminho.match(/^\/curso\/([^/]+)\/aula\/[^/]+(\/leitura)?$/);
  if (aula) return aula[2] ? caminho.replace(/\/leitura$/, '') : `/curso/${aula[1]}`;
  const inspecao = caminho.match(/^\/curso\/([^/]+)\/(inspecionar|caderno)$/);
  if (inspecao) return `/curso/${inspecao[1]}`;
  if (/^\/curso\/[^/]+$/.test(caminho)) return '/biblioteca';
  if (caminho === inicial || caminho === '') return null;
  return inicial;
}
