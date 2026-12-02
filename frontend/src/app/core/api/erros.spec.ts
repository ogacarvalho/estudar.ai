import { HttpErrorResponse } from '@angular/common/http';
import { mensagensDeErro } from './erros';

describe('mensagensDeErro', () => {
  it('lista as mensagens de validação', () => {
    const erro = new HttpErrorResponse({
      status: 400,
      error: { title: 'Validação', errors: { Email: ['E-mail inválido.'], Senha: ['Senha curta.'] } },
    });
    expect(mensagensDeErro(erro)).toEqual(['E-mail inválido.', 'Senha curta.']);
  });

  it('usa o título quando não há erros de validação', () => {
    const erro = new HttpErrorResponse({ status: 401, error: { title: 'E-mail ou senha inválidos.' } });
    expect(mensagensDeErro(erro)).toEqual(['E-mail ou senha inválidos.']);
  });

  it('avisa quando o servidor está fora do ar', () => {
    expect(mensagensDeErro(new HttpErrorResponse({ status: 0 }))).toEqual(['Não foi possível conectar ao servidor.']);
  });

  it('trata erros que não vieram do HTTP', () => {
    expect(mensagensDeErro(new Error('x'))).toEqual(['Algo deu errado. Tente novamente.']);
  });
});
