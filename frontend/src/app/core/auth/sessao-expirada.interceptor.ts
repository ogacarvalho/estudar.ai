import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessaoService } from './sessao.service';

/** Se a API responder 401 numa rota protegida, a sessão expirou: limpa e volta para o login. */
export const sessaoExpiradaInterceptor: HttpInterceptorFn = (req, next) => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  const rotaDeConta = req.url.startsWith('/api/contas/');

  return next(req).pipe(
    catchError((erro: unknown) => {
      if (erro instanceof HttpErrorResponse && erro.status === 401 && !rotaDeConta && sessao.logado()) {
        sessao.encerrarLocalmente();
        void router.navigate(['/entrar']);
      }
      return throwError(() => erro);
    }),
  );
};
