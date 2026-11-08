import { ModuloItem } from '../../core/api/modelos';

/** Texto seguro dentro de ["..."] do Mermaid: sem aspas nem quebras, e curto para o mapa não virar um muro. */
function rotulo(texto: string, limite = 42): string {
  const limpo = texto.replace(/["`\n\r]/g, "'").replace(/\s+/g, ' ').trim();
  return limpo.length > limite ? `${limpo.slice(0, limite - 1).trimEnd()}…` : limpo;
}

/**
 * Mapa do curso (PRODUTO.md §6.5): mapa mental com o curso no centro, os módulos em volta e as aulas de cada
 * módulo. Montado da estrutura do curso, sem IA. Aulas concluídas ganham um ✓.
 */
export function mapaMermaid(titulo: string, modulos: ModuloItem[]): string {
  const linhas = ['mindmap', `  raiz(("${rotulo(titulo, 48)}"))`];
  modulos.forEach((m, i) => {
    linhas.push(`    m${i}["${rotulo(`${m.ordem}. ${m.titulo}`)}"]`);
    m.aulas.forEach((a, j) => linhas.push(`      a${i}_${j}["${a.concluida ? '✓ ' : ''}${rotulo(a.titulo)}"]`));
  });
  return linhas.join('\n');
}
