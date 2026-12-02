import { formatarDuracao } from './cursos.api';

describe('formatarDuracao', () => {
  it('mostra minutos abaixo de uma hora', () => {
    expect(formatarDuracao(45)).toBe('45 min');
  });

  it('arredonda horas para meia hora, com vírgula', () => {
    expect(formatarDuracao(120)).toBe('2 h');
    expect(formatarDuracao(95)).toBe('1,5 h');
    expect(formatarDuracao(200)).toBe('3,5 h');
  });
});
