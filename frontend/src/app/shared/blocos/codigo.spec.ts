import { describe, expect, it } from 'vitest';
import { idLinguagem, nomeLinguagem } from './codigo';

describe('linguagens do bloco de código', () => {
  it('reconhece os nomes que a IA escreve para a mesma linguagem', () => {
    expect(idLinguagem('C#')).toBe('csharp');
    expect(idLinguagem('JS')).toBe('javascript');
    expect(idLinguagem('html')).toBe('xml');
    expect(idLinguagem(' Python ')).toBe('python');
    expect(idLinguagem(null)).toBe('texto');
  });

  it('mostra um nome amigável, ou o original quando não conhece', () => {
    expect(nomeLinguagem('csharp')).toBe('C#');
    expect(nomeLinguagem('shell')).toBe('Terminal');
    expect(nomeLinguagem('excel')).toBe('Fórmula');
    expect(nomeLinguagem('Haskell')).toBe('Haskell');
  });
});
