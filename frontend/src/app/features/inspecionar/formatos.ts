/** Formatação compacta usada na ferramenta Inspecionar. */
const numeroBr = new Intl.NumberFormat('pt-BR');

export function usd(valor: number | null | undefined, casas = 4): string {
  return `US$ ${(valor ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}`;
}

export function numero(valor: number | null | undefined): string {
  return numeroBr.format(valor ?? 0);
}

export function segundos(ms: number | null | undefined): string {
  if (!ms) return '—';
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
}

export function dataHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** Estimativa grosseira de tokens (português ≈ 3,5 caracteres por token). */
export function tokensEstimados(texto: string): number {
  return Math.round(texto.length / 3.5);
}

/** Texto exibível de qualquer valor: strings como estão, o resto como JSON indentado. */
export function comoTexto(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  return typeof valor === 'string' ? valor : JSON.stringify(valor, null, 2);
}
