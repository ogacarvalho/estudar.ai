import { Routes } from '@angular/router';
import { adminGuard, autenticadoGuard, inicioGuard, podeGerarGuard, visitanteGuard } from './core/auth/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [inicioGuard], children: [] },
  {
    path: 'certificado/:codigo',
    title: 'Verificar certificado · CourseAI',
    loadComponent: () => import('./features/certificado/verificar-certificado').then((m) => m.VerificarCertificado),
  },
  {
    path: 'entrar',
    canActivate: [visitanteGuard],
    title: 'Entrar · CourseAI',
    loadComponent: () => import('./features/entrar/entrar').then((m) => m.Entrar),
  },
  {
    path: '',
    canActivate: [autenticadoGuard],
    loadComponent: () => import('./features/layout/shell').then((m) => m.Shell),
    children: [
      {
        path: 'gerar',
        canActivate: [podeGerarGuard],
        title: 'Gerar curso · CourseAI',
        loadComponent: () => import('./features/gerar/gerar').then((m) => m.Gerar),
      },
      {
        path: 'biblioteca',
        title: 'Biblioteca · CourseAI',
        loadComponent: () => import('./features/biblioteca/biblioteca').then((m) => m.Biblioteca),
      },
      {
        path: 'curso/:id',
        title: 'Curso · CourseAI',
        loadComponent: () => import('./features/curso/curso').then((m) => m.Curso),
      },
      {
        path: 'curso/:id/inspecionar',
        canActivate: [adminGuard],
        title: 'Inspecionar · CourseAI',
        loadComponent: () => import('./features/inspecionar/inspecionar').then((m) => m.Inspecionar),
      },
      {
        path: 'curso/:id/caderno',
        title: 'Caderno · CourseAI',
        loadComponent: () => import('./features/caderno/caderno').then((m) => m.Caderno),
      },
      {
        path: 'curso/:id/aula/:aulaId',
        title: 'Aula · CourseAI',
        loadComponent: () => import('./features/aula/aula').then((m) => m.AulaPagina),
      },
      {
        path: 'curso/:id/aula/:aulaId/leitura',
        title: 'Modo leitura · CourseAI',
        loadComponent: () => import('./features/leitura/leitura').then((m) => m.Leitura),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
