/** Contratos da API (espelham os DTOs do backend). */

export type StatusCurso = 'gerando_roteiro' | 'pronto' | 'completando' | 'completo' | 'falhou' | 'arquivado';
export type Acao =
  | 'inscrever' | 'desinscrever' | 'publicar' | 'despublicar' | 'arquivar' | 'completar'
  | 'regerar_roteiro' | 'regerar_conteudo' | 'baixar_pdf' | 'baixar_audiolivro' | 'inspecionar' | 'escolher_voz';

export interface CursoResumo {
  id: string;
  titulo: string;
  descricao: string;
  status: StatusCurso;
  origem: 'plataforma' | 'usuario';
  visibilidade: 'privado' | 'publico';
  genero: string;
  totalAulas: number;
  aulasGeradas: number;
  minutosEstimados: number;
  percentual: number | null;
  inscrito: boolean;
  concluido: boolean;
  capaUrl: string | null;
  ultimaAulaId: string | null;
  acoes: Acao[];
  ehDono: boolean;
}

export interface LimiteMensal {
  ilimitado: boolean;
  usados: number;
  limite: number;
  restantes: number;
}

export interface AulaItem {
  id: string;
  ordem: number;
  titulo: string;
  status: 'pendente' | 'gerando' | 'pronta' | 'falhou';
  minutosEstimados: number;
  concluida: boolean;
}

export interface ModuloItem {
  id: string;
  ordem: number;
  titulo: string;
  objetivo: string;
  liberado: boolean;
  aulas: AulaItem[];
}

export interface CursoDetalhe {
  id: string;
  titulo: string;
  descricao: string;
  status: StatusCurso;
  origem: 'plataforma' | 'usuario';
  visibilidade: 'privado' | 'publico';
  genero: string;
  totalAulas: number;
  aulasGeradas: number;
  minutosEstimados: number;
  ehDono: boolean;
  capaUrl: string | null;
  capaPendente: boolean;
  publicoAlvo: string | null;
  objetivos: string[];
  preRequisitos: string[];
  inscricao: { percentual: number; ultimaAulaId: string | null; concluidaEm: string | null } | null;
  modulos: ModuloItem[];
  acoes: Acao[];
  /** Admin olhando o curso de outra pessoa: vê e inspeciona, mas não abre aulas nem gera conteúdo. */
  somenteLeitura: boolean;
  /** Aviso geral do curso (ex.: conteúdo educativo), definido uma vez pelo roteiro. */
  aviso: string | null;
  /** Planilha de dados que o curso usa nas aulas (gerada com o roteiro); null se o curso não pratica num arquivo. */
  arquivoPratica: { url: string; nome: string; descricao: string | null } | null;
  /** Voz da narração escolhida (null = a padrão). */
  voz: string | null;
}

/** Voz da narração que o dono pode escolher para o curso, com a amostra (a mesma frase para todas). */
export interface Voz {
  id: string;
  nome: string;
  descricao: string;
  padrao: boolean;
  amostraUrl: string;
}

export type ResultadoCriacao =
  | { resultado: 'criado'; cursoId: string }
  | { resultado: 'similares'; cursos: { id: string; titulo: string; descricao: string }[] };

// ── Blocos de aula (docs/GERACAO.md §6) ─────────────────────────────

export type Bloco =
  | { tipo: 'texto'; markdown: string }
  | { tipo: 'passo_a_passo'; titulo: string | null; passos: { titulo: string; descricao: string; dica: string | null }[] }
  | { tipo: 'lista_materiais'; titulo: string; itens: { nome: string; quantidade: string | null; observacao: string | null }[] }
  | { tipo: 'codigo'; linguagem: string; codigo: string; explicacao: string; arquivo?: string | null; saida?: string | null }
  | { tipo: 'formula'; latex: string; leitura: string; explicacao: string }
  | { tipo: 'exemplo_resolvido'; enunciado: string; passos: string[]; resposta: string }
  | {
      tipo: 'exercicio';
      enunciado: string;
      modalidade: 'aberto' | 'multipla_escolha' | 'pratico';
      alternativas: string[] | null;
      resposta: string;
      explicacao: string;
      /** Título da aula anterior que esta questão retoma (prática espaçada). */
      retoma?: string | null;
    }
  | { tipo: 'tabela'; titulo: string | null; colunas: string[]; linhas: string[][] }
  | { tipo: 'atalhos'; itens: { acao: string; windows: string | null; mac: string | null }[] }
  | { tipo: 'vocabulario'; itens: { termo: string; leitura?: string | null; traducao: string; exemplo: string | null }[] }
  | { tipo: 'dialogo'; falas: { personagem: string; texto: string; leitura?: string | null; traducao: string | null }[] }
  | { tipo: 'dica'; texto: string }
  | { tipo: 'alerta'; nivel: 'atencao' | 'seguranca'; texto: string }
  | { tipo: 'diagrama'; mermaid: string; legenda: string }
  | {
      tipo: 'imagem'; prompt: string; estilo: string; alt: string; legenda: string; url?: string | null;
      /** "abertura": a imagem larga que abre a aula, como a capa de um capítulo. */
      papel?: 'abertura' | null;
    }
  | { tipo: 'resumo'; pontos: string[]; gancho?: string | null }
  | { tipo: 'pronuncia'; itens: { palavra: string; leitura?: string | null; silabas: string; observacao: string | null }[] }
  | { tipo: 'checklist'; itens: string[] }
  | BlocoCalculadora
  | BlocoModelo;

export type UnidadeCalculo = 'reais' | 'porcentagem' | 'numero';

/** Calculadora interativa: a IA define variáveis e fórmulas; o navegador calcula. */
export interface BlocoCalculadora {
  tipo: 'calculadora';
  titulo: string;
  variaveis: { nome: string; rotulo: string; unidade: UnidadeCalculo; valor: number; sufixo: string | null }[];
  resultados: { rotulo: string; formula: string; unidade: UnidadeCalculo; sufixo: string | null }[];
  explicacao: string;
}

/** Modelo para baixar: planilha (CSV) ou texto. */
export interface BlocoModelo {
  tipo: 'modelo';
  titulo: string;
  descricao: string;
  formato: 'planilha' | 'texto';
  colunas: string[] | null;
  linhas: string[][] | null;
  texto: string | null;
}

export interface Aula {
  id: string;
  titulo: string;
  objetivo: string | null;
  status: 'pronta' | 'gerando' | 'falhou' | 'indisponivel';
  erro: string | null;
  conteudo: { blocos: Bloco[] } | null;
  minutosEstimados: number;
  concluida: boolean;
  cursoId: string;
  cursoTitulo: string;
  moduloOrdem: number;
  moduloTitulo: string;
  anterior: { id: string; titulo: string } | null;
  proxima: { id: string; titulo: string } | null;
  percentual: number;
  audioUrl: string | null;
  /** Em que segundo começa cada bloco no áudio (bloco -1 = título). */
  audioMarcas: { inicio: number; bloco: number }[] | null;
  imagensPendentes: boolean;
  /** Planilha de dados do curso, para o aluno praticar (null se o curso não tem). */
  arquivoPraticaUrl: string | null;
}

export interface ResultadoConclusao {
  percentual: number;
  cursoConcluido: boolean;
  proximaAulaId: string | null;
}

export interface EstadoAudio {
  status: 'pronto' | 'gerando' | 'falhou';
  url?: string;
  marcas?: { inicio: number; bloco: number }[] | null;
  erro?: string;
}

export interface EstadoDerivado {
  status: 'nenhum' | 'pendente' | 'processando' | 'pronto' | 'falhou';
  url: string | null;
}

export interface Derivados {
  pdf: EstadoDerivado;
  audiolivro: EstadoDerivado;
}

export interface EstadoCertificado {
  disponivel: boolean;
  emitido: boolean;
  status: 'nenhum' | 'gerando' | 'pronto';
  codigo: string | null;
  url: string | null;
  nomeSalvo: string | null;
}

export interface CertificadoVerificado {
  codigo: string;
  nomeAluno: string;
  tituloCurso: string;
  horas: number;
  temas: string[];
  emitidoEm: string;
}

// ── Estudo: marca-texto, notas, professor e caderno (PRODUTO.md §6) ──

export interface Marcacao {
  id: string;
  aulaId: string;
  /** Índice do bloco da aula em que o trecho está. */
  bloco: number;
  trecho: string;
  /** Qual repetição do trecho dentro do bloco (0 = a primeira). */
  ocorrencia: number;
  nota: string | null;
  criadoEm: string;
}

export type ModoDuvida = 'pergunta' | 'simples' | 'exemplo' | 'analogia';

export interface Duvida {
  id: string;
  aulaId: string;
  modo: ModoDuvida;
  trecho: string | null;
  pergunta: string | null;
  resposta: string;
  guardada: boolean;
  criadoEm: string;
}

/** Dúvidas usadas hoje; total null = sem limite. */
export interface LimiteDuvidas {
  usadas: number;
  total: number | null;
}

export interface EstudoAula {
  marcacoes: Marcacao[];
  duvidas: Duvida[];
  limite: LimiteDuvidas;
}

export interface AulaNoCaderno {
  aulaId: string;
  titulo: string;
  moduloOrdem: number;
  aulaOrdem: number;
  marcacoes: Marcacao[];
  duvidas: Duvida[];
}
