import { HttpErrorResponse } from '@angular/common/http';

interface ProblemDetails {
  title?: string;
  errors?: Record<string, string[]>;
}

/**
 * Converte o erro da API (ProblemDetails) em mensagens legíveis.
 * Erros de validação viram uma lista; os demais usam o título.
 */
export function mensagensDeErro(erro: unknown): string[] {
  if (!(erro instanceof HttpErrorResponse)) return ['Algo deu errado. Tente novamente.'];
  if (erro.status === 0) return ['Não foi possível conectar ao servidor.'];

  const corpo = erro.error as ProblemDetails | null;
  if (corpo?.errors) {
    const mensagens = Object.values(corpo.errors).flat();
    if (mensagens.length > 0) return mensagens;
  }
  return [corpo?.title ?? 'Algo deu errado. Tente novamente.'];
}
