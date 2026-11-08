import { ModuloItem } from '../../core/api/modelos';
import { mapaMermaid } from './mapa-curso';

const aula = (titulo: string, concluida = false) =>
  ({ id: titulo, ordem: 1, titulo, status: 'pronta', minutosEstimados: 5, concluida }) as const;

describe('mapaMermaid', () => {
  it('põe o curso no centro, módulos em volta e aulas dentro, marcando as concluídas', () => {
    const modulos: ModuloItem[] = [
      { id: 'm', ordem: 1, titulo: 'Base', objetivo: '', liberado: true, aulas: [aula('Juros "simples"', true), aula('Compostos')] },
    ];
    expect(mapaMermaid('Juros', modulos)).toBe([
      'mindmap',
      '  raiz(("Juros"))',
      '    m0["1. Base"]',
      `      a0_0["✓ Juros 'simples'"]`,
      '      a0_1["Compostos"]',
    ].join('\n'));
  });

  it('encurta títulos longos', () => {
    const modulos: ModuloItem[] = [{ id: 'm', ordem: 1, titulo: 'x'.repeat(80), objetivo: '', liberado: true, aulas: [] }];
    expect(mapaMermaid('T', modulos)).toContain('…"]');
  });
});
