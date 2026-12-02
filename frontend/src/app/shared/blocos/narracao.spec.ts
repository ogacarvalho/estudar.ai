import { Bloco } from '../../core/api/modelos';
import { textoNarracao } from './narracao';

describe('textoNarracao', () => {
  it('lê o texto sem marcações de markdown', () => {
    const blocos: Bloco[] = [{ tipo: 'texto', markdown: 'Um **pão** com `fermento` e [link](http://x)' }];
    expect(textoNarracao(blocos)).toEqual(['Um pão com fermento e link']);
  });

  it('não lê código nem tabela, só avisa que estão na tela', () => {
    const blocos: Bloco[] = [
      { tipo: 'codigo', linguagem: 'python', codigo: 'print(1)', explicacao: 'Imprime um.' },
      { tipo: 'tabela', titulo: 'Preços', colunas: ['a'], linhas: [['1']] },
    ];
    expect(textoNarracao(blocos)).toEqual(['Imprime um. O código está na tela.', 'Tabela na tela: Preços.']);
  });

  it('numera passos e lê fórmula por extenso', () => {
    const blocos: Bloco[] = [
      { tipo: 'passo_a_passo', titulo: null, passos: [{ titulo: 'Misture', descricao: 'Tudo junto.', dica: null }] },
      { tipo: 'formula', latex: 'a^2', leitura: 'a ao quadrado', explicacao: 'Área.' },
    ];
    expect(textoNarracao(blocos)).toEqual(['Passo 1: Misture. Tudo junto.', 'a ao quadrado. Área.']);
  });

  it('exercício lê só o enunciado (não entrega a resposta)', () => {
    const blocos: Bloco[] = [
      { tipo: 'exercicio', enunciado: 'Quanto é 2+2?', modalidade: 'aberto', alternativas: null, resposta: '4', explicacao: 'Soma.' },
    ];
    expect(textoNarracao(blocos)).toEqual(['Exercício: Quanto é 2+2?']);
  });
});
