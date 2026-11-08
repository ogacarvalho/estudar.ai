import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CursosApi } from '../api/cursos.api';
import { CursoResumo } from '../api/modelos';
import { NotificacaoService } from '../../shared/ui/notificacao';
import { AcompanhamentoGeracaoService } from './acompanhamento.service';

const curso = (id: string, status: string, titulo = 'Excel para o trabalho'): CursoResumo =>
  ({ id, status, titulo } as CursoResumo);

describe('AcompanhamentoGeracaoService', () => {
  let respostas: CursoResumo[][];
  let rotaAtual: string;
  let servico: AcompanhamentoGeracaoService;
  let notificacao: NotificacaoService;

  /** Uma rodada de verificação (o que o temporizador faria). */
  const verificar = () => (servico as unknown as { verificar(): Promise<void> }).verificar();

  beforeEach(() => {
    respostas = [];
    rotaAtual = '/biblioteca';
    TestBed.configureTestingModule({
      providers: [
        { provide: CursosApi, useValue: { meus: async () => respostas.shift() ?? [] } },
        { provide: Router, useValue: { get url() { return rotaAtual; } } },
      ],
    });
    servico = TestBed.inject(AcompanhamentoGeracaoService);
    notificacao = TestBed.inject(NotificacaoService);
  });

  afterEach(() => servico.parar());

  it('avisa, com link, quando o roteiro fica pronto', async () => {
    respostas.push([curso('c1', 'gerando_roteiro')], [curso('c1', 'pronto')]);
    await verificar();
    expect(notificacao.atual()).toBeNull();

    await verificar();
    expect(notificacao.atual()?.texto).toContain('está pronto');
    expect(notificacao.atual()?.acao?.link).toEqual(['/curso', 'c1']);
    expect(servico.mudancas()).toBe(1);
  });

  it('avisa a falha como erro', async () => {
    respostas.push([curso('c1', 'gerando_roteiro')], [curso('c1', 'falhou')]);
    await verificar();
    await verificar();
    expect(notificacao.atual()?.tipo).toBe('erro');
  });

  it('não avisa quem já está na página do curso, mas atualiza as listas', async () => {
    respostas.push([curso('c1', 'gerando_roteiro')], [curso('c1', 'pronto')]);
    await verificar();
    rotaAtual = '/curso/c1';
    await verificar();
    expect(notificacao.atual()).toBeNull();
    expect(servico.mudancas()).toBe(1);
  });
});
