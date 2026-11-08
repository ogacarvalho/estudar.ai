import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Aviso do diagnóstico automático: "atencao" = regra do prompt descumprida; "info" = vale olhar. */
export interface Aviso { nivel: 'atencao' | 'info'; texto: string; }

export interface DiagnosticoAula {
  palavras: number;
  blocos: Record<string, number>;
  blocosNaResposta: number | null;
  avisos: Aviso[];
}

export interface DiagnosticoRoteiro {
  modulos: number;
  aulas: number;
  minutosTotais: number;
  imagens: number;
  diagramas: number;
  avisos: Aviso[];
}

export interface PlanoAula {
  titulo: string;
  objetivo: string;
  conceitos_chave: string[];
  blocos_planejados: string[];
  exemplos_sugeridos: string[];
  /** Roteiros antigos: uma mídia por aula. */
  midia?: { tipo: string; descricao: string } | null;
  /** Roteiros novos: imagens e diagramas da aula, na ordem. */
  visuais?: { tipo: string; descricao: string }[] | null;
  notas_para_redator: string;
  minutos_estimados: number;
}

export interface AulaInspecao {
  id: string;
  ordem: number;
  titulo: string;
  status: string;
  erro: string | null;
  versaoConteudo: number;
  geradaEm: string | null;
  minutosEstimados: number;
  audioArquivoId: string | null;
  chamadas: number;
  plano: PlanoAula;
  conteudo: { blocos: Record<string, unknown>[] } | null;
  narracao: string[] | null;
  diagnostico: DiagnosticoAula | null;
}

export interface ModuloInspecao { id: string; ordem: number; titulo: string; objetivo: string; aulas: AulaInspecao[]; }

export interface ChamadaResumo {
  id: string;
  etapa: string;
  aulaId: string | null;
  provedor: string;
  modelo: string;
  esforco: string;
  maxTokens: number;
  sucesso: boolean;
  erro: string | null;
  tokensEntrada: number;
  tokensSaida: number;
  tokensCacheLeitura: number;
  tokensCacheEscrita: number;
  custoUsd: number;
  duracaoMs: number;
  criadoEm: string;
}

export interface ChamadaCompleta extends ChamadaResumo {
  cursoId: string | null;
  system: string[];
  mensagem: string;
  schema: unknown;
  resposta: unknown;
}

/** Pedido montado agora com os prompts e a configuração atuais. */
export interface PedidoAtual {
  etapa: string;
  modelo: string;
  esforco: string;
  maxTokens: number;
  system: string[];
  mensagem: string;
  schema: unknown;
  observacao: string;
}

export interface ArquivoInspecao {
  id: string;
  tipo: string;
  status: string;
  prompt: string | null;
  promptFinal: string | null;
  provedor: string | null;
  custoUsd: number;
  erro: string | null;
  mime: string;
  tamanhoBytes: number | null;
  criadoEm: string;
  url: string | null;
}

export interface JobInspecao {
  id: string;
  tipo: string;
  alvoId: string;
  status: string;
  prioridade: number;
  tentativas: number;
  maxTentativas: number;
  erro: string | null;
  chave: string;
  criadoEm: string;
  iniciadoEm: string | null;
  finalizadoEm: string | null;
}

export interface CustoEtapa {
  etapa: string;
  modelo: string;
  chamadas: number;
  custoUsd: number;
  tokensEntrada: number | null;
  tokensSaida: number | null;
  tokensCacheLeitura: number | null;
  duracaoMediaMs: number | null;
}

export interface GeneroInspecao {
  id: string;
  slug: string;
  nome: string;
  descricao: string;
  versao: number;
  ativo: boolean;
  blocosPermitidos: string[];
  estiloImagem: string;
  orientacoesRoteiro: string;
  orientacoesRedator: string;
  evitar: string;
}

export interface CursoInspecao {
  id: string;
  titulo: string;
  descricao: string;
  status: string;
  origem: string;
  visibilidade: string;
  versaoRoteiro: number;
  totalAulas: number;
  aulasGeradas: number;
  minutosEstimados: number;
  custoUsd: number;
  orcamentoUsd: number;
  capaArquivoId: string | null;
  publicadoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
  inscritos: number;
  dono: { id: string; email: string; nome: string; plano: string; papel: string };
  genero: GeneroInspecao;
}

export interface RoteiroJson {
  titulo: string;
  descricao: string;
  publico_alvo: string;
  pre_requisitos: string[];
  objetivos: string[];
  ficha_do_curso?: string[] | null;
  capa: { prompt_imagem: string; alt: string };
  modulos: { titulo: string; objetivo: string; aulas: PlanoAula[] }[];
}

export interface AcessoAdmin { email: string; nome: string; acao: string; criadoEm: string; }

export interface Inspecao {
  curso: CursoInspecao;
  /** Quando admins viram ou agiram sobre este curso (se for de outra pessoa). */
  acessosAdmin: AcessoAdmin[];
  triagem: { pedidoOriginal: string; tituloCanonico: string; palavrasChave: string[] };
  configuracao: {
    provedorIa: string;
    modelos: Record<string, string>;
    esforcos: Record<string, string>;
    maxTokensRoteiro: number;
    orcamentoPorCurso: number;
    limiarSimilaridade: number;
    estimativaPorEtapa: Record<string, number>;
    imagem: { provedor: string; modelo: string; qualidade: string };
  };
  roteiro: { json: RoteiroJson; diagnostico: DiagnosticoRoteiro; temRespostaBruta: boolean } | null;
  modulos: ModuloInspecao[];
  chamadas: ChamadaResumo[];
  custos: CustoEtapa[];
  arquivos: ArquivoInspecao[];
  jobs: JobInspecao[];
}

/** Ferramenta Inspecionar (só admin). */
@Injectable({ providedIn: 'root' })
export class InspecaoApi {
  private readonly http = inject(HttpClient);

  inspecao(cursoId: string): Promise<Inspecao> {
    return firstValueFrom(this.http.get<Inspecao>(`/api/admin/cursos/${cursoId}/inspecao`));
  }

  chamada(id: string): Promise<ChamadaCompleta> {
    return firstValueFrom(this.http.get<ChamadaCompleta>(`/api/admin/chamadas-ia/${id}`));
  }

  pedidoRoteiro(cursoId: string): Promise<PedidoAtual> {
    return firstValueFrom(this.http.get<PedidoAtual>(`/api/admin/cursos/${cursoId}/pedido-roteiro`));
  }

  pedidoAula(aulaId: string): Promise<PedidoAtual> {
    return firstValueFrom(this.http.get<PedidoAtual>(`/api/admin/aulas/${aulaId}/pedido`));
  }

  urlExportar(cursoId: string): string {
    return `/api/admin/cursos/${cursoId}/exportar`;
  }
}
