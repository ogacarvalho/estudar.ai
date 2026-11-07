import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessaoService } from './sessao.service';

/** Exige login. */
export const autenticadoGuard: CanActivateFn = async () => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  await sessao.carregar();
  return sessao.logado() || router.createUrlTree(['/entrar']);
};

/** Exige assinante ou admin. */
export const podeGerarGuard: CanActivateFn = async () => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  await sessao.carregar();
  return sessao.podeGerar() || router.createUrlTree(['/biblioteca']);
};

/** Tela de login: quem já está logado vai para a página inicial do seu plano. */
export const visitanteGuard: CanActivateFn = async () => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  await sessao.carregar();
  return !sessao.logado() || router.createUrlTree([sessao.rotaInicial()]);
};

/** Rota raiz: redireciona conforme o plano. */
export const inicioGuard: CanActivateFn = async () => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  await sessao.carregar();
  return router.createUrlTree([sessao.logado() ? sessao.rotaInicial() : '/entrar']);
};
