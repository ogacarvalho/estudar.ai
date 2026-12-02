import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Perfil, SessaoService } from './sessao.service';

const perfil = (parcial: Partial<Perfil>): Perfil => ({
  id: '1', email: 'a@b.com', nomeExibicao: 'A', nomeCertificado: null,
  plano: 'free', papel: 'usuario', tema: 'escuro', podeGerar: false, ...parcial,
});

describe('SessaoService', () => {
  let sessao: SessaoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    sessao = TestBed.inject(SessaoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('free começa na biblioteca', async () => {
    const carregando = sessao.carregar();
    http.expectOne('/api/contas/eu').flush(perfil({}));
    await carregando;
    expect(sessao.rotaInicial()).toBe('/biblioteca');
  });

  it('assinante começa em gerar', async () => {
    const carregando = sessao.carregar();
    http.expectOne('/api/contas/eu').flush(perfil({ plano: 'assinante', podeGerar: true }));
    await carregando;
    expect(sessao.rotaInicial()).toBe('/gerar');
  });

  it('sem cookie, fica deslogado e carrega só uma vez', async () => {
    const carregando = sessao.carregar();
    http.expectOne('/api/contas/eu').flush(null, { status: 401, statusText: 'Unauthorized' });
    await carregando;
    await sessao.carregar();   // não faz nova requisição
    expect(sessao.logado()).toBe(false);
  });
});
