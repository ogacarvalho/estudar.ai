/**
 * Avaliador de expressões das calculadoras (sem eval): números, variáveis, + - * / ^, parênteses e as funções
 * min, max, round, abs e sqrt. Qualquer outra coisa é erro, e a calculadora mostra "—" em vez de um número errado.
 */

type Funcao = (...args: number[]) => number;

const FUNCOES: Record<string, Funcao> = {
  min: Math.min,
  max: Math.max,
  round: (x, casas = 0) => Math.round(x * 10 ** casas) / 10 ** casas,
  abs: Math.abs,
  sqrt: Math.sqrt,
};

type Token = { tipo: 'num'; valor: number } | { tipo: 'id'; valor: string } | { tipo: 'op'; valor: string };

function tokenizar(texto: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    if (/\s/.test(c)) { i++; continue; }
    const numero = /^\d+(?:[.,]\d+)?/.exec(texto.slice(i));
    if (numero) { tokens.push({ tipo: 'num', valor: Number(numero[0].replace(',', '.')) }); i += numero[0].length; continue; }
    const nome = /^[a-zA-Z_]\w*/.exec(texto.slice(i));
    if (nome) { tokens.push({ tipo: 'id', valor: nome[0] }); i += nome[0].length; continue; }
    if ('+-*/^(),'.includes(c)) { tokens.push({ tipo: 'op', valor: c }); i++; continue; }
    throw new Error(`Caractere inesperado: ${c}`);
  }
  return tokens;
}

/** Calcula a expressão com os valores das variáveis. Lança erro se a expressão for inválida. */
export function avaliar(expressao: string, variaveis: Record<string, number>): number {
  const tokens = tokenizar(expressao);
  let pos = 0;
  const olhar = () => tokens[pos];
  const op = (v: string) => olhar()?.tipo === 'op' && olhar()!.valor === v;
  const esperar = (v: string) => { if (!op(v)) throw new Error(`Esperava ${v}`); pos++; };

  // soma := produto (('+'|'-') produto)*
  const soma = (): number => {
    let v = produto();
    while (op('+') || op('-')) v = tokens[pos++].valor === '+' ? v + produto() : v - produto();
    return v;
  };
  // produto := unario (('*'|'/') unario)*
  const produto = (): number => {
    let v = unario();
    while (op('*') || op('/')) v = tokens[pos++].valor === '*' ? v * unario() : v / unario();
    return v;
  };
  // unario := '-' unario | potencia   (−2^2 = −4, como na matemática)
  const unario = (): number => {
    if (op('-')) { pos++; return -unario(); }
    if (op('+')) { pos++; return unario(); }
    return potencia();
  };
  // potencia := atomo ('^' unario)?   (associativa à direita)
  const potencia = (): number => {
    const base = atomo();
    if (op('^')) { pos++; return base ** unario(); }
    return base;
  };
  const atomo = (): number => {
    const t = tokens[pos++];
    if (!t) throw new Error('Expressão incompleta');
    if (t.tipo === 'num') return t.valor;
    if (t.tipo === 'op' && t.valor === '(') { const v = soma(); esperar(')'); return v; }
    if (t.tipo === 'id') {
      if (op('(')) {
        const funcao = FUNCOES[t.valor.toLowerCase()];
        if (!funcao) throw new Error(`Função desconhecida: ${t.valor}`);
        pos++;
        const args = [soma()];
        while (op(',')) { pos++; args.push(soma()); }
        esperar(')');
        return funcao(...args);
      }
      if (!(t.valor in variaveis)) throw new Error(`Variável desconhecida: ${t.valor}`);
      return variaveis[t.valor];
    }
    throw new Error('Expressão inválida');
  };

  const resultado = soma();
  if (pos < tokens.length) throw new Error('Sobrou texto na expressão');
  return resultado;
}
