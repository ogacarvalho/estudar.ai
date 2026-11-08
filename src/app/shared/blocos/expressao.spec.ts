import { avaliar } from './expressao';

describe('avaliar', () => {
  it('respeita precedência, parênteses e potência', () => {
    expect(avaliar('2 + 3 * 4', {})).toBe(14);
    expect(avaliar('(2 + 3) * 4', {})).toBe(20);
    expect(avaliar('2 ^ 3 ^ 2', {})).toBe(512);
    expect(avaliar('-2 ^ 2', {})).toBe(-4);
  });

  it('usa variáveis e funções (juros compostos com aportes)', () => {
    const v = avaliar('round(aporte * ((1 + taxa/100)^meses - 1) / (taxa/100), 2)', { aporte: 100, taxa: 1, meses: 12 });
    expect(v).toBeCloseTo(1268.25, 2);
    expect(avaliar('max(a, b) - min(a, b)', { a: 3, b: 10 })).toBe(7);
  });

  it('recusa o que não é matemática', () => {
    expect(() => avaliar('alert(1)', {})).toThrow();
    expect(() => avaliar('x + 1', {})).toThrow();
    expect(() => avaliar('2 +', {})).toThrow();
    expect(() => avaliar('window.location', {})).toThrow();
  });
});
