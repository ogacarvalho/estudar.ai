import { rotaAcima } from './voltar-com-esc';

describe('rotaAcima', () => {
  it('sobe um nível por vez até a tela inicial', () => {
    expect(rotaAcima('/curso/c1/aula/a1/leitura', '/gerar')).toBe('/curso/c1/aula/a1');
    expect(rotaAcima('/curso/c1/aula/a1', '/gerar')).toBe('/curso/c1');
    expect(rotaAcima('/curso/c1/inspecionar', '/gerar')).toBe('/curso/c1');
    expect(rotaAcima('/curso/c1/caderno', '/gerar')).toBe('/curso/c1');
    expect(rotaAcima('/curso/c1?x=1', '/gerar')).toBe('/biblioteca');
    expect(rotaAcima('/biblioteca', '/gerar')).toBe('/gerar');
    expect(rotaAcima('/gerar', '/gerar')).toBeNull();
  });

  it('para quem não gera cursos, a biblioteca é a tela inicial', () => {
    expect(rotaAcima('/curso/c1', '/biblioteca')).toBe('/biblioteca');
    expect(rotaAcima('/biblioteca', '/biblioteca')).toBeNull();
  });
});
