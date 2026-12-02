import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  Acao, Aula, CertificadoVerificado, CursoDetalhe, CursoResumo, Derivados, EstadoAudio, EstadoCertificado, LimiteMensal,
  ResultadoConclusao, ResultadoCriacao, Voz,
} from './modelos';

const ROTA_ACAO: Partial<Record<Acao, string>> = {
  publicar: 'publicar',
  despublicar: 'despublicar',
  completar: 'completar',
  regerar_roteiro: 'regerar-roteiro',
  regerar_conteudo: 'regerar-conteudo',
};

/** Cursos, aulas e biblioteca. */
@Injectable({ providedIn: 'root' })
export class CursosApi {
  private readonly http = inject(HttpClient);

  criar(pedido: string): Promise<ResultadoCriacao> {
    return firstValueFrom(this.http.post<ResultadoCriacao>('/api/cursos', { pedido }));
  }

  limite(): Promise<LimiteMensal> {
    return firstValueFrom(this.http.get<LimiteMensal>('/api/cursos/limite'));
  }

  vozes(): Promise<Voz[]> {
    return firstValueFrom(this.http.get<Voz[]>('/api/vozes'));
  }

  escolherVoz(id: string, voz: string): Promise<unknown> {
    return firstValueFrom(this.http.put(`/api/cursos/${id}/voz`, { voz }));
  }

  obter(id: string): Promise<CursoDetalhe> {
    return firstValueFrom(this.http.get<CursoDetalhe>(`/api/cursos/${id}`));
  }

  executar(id: string, acao: Acao): Promise<unknown> {
    switch (acao) {
      case 'inscrever':
        return firstValueFrom(this.http.post(`/api/cursos/${id}/inscricao`, {}));
      case 'desinscrever':
        return firstValueFrom(this.http.delete(`/api/cursos/${id}/inscricao`));
      case 'arquivar':
        return firstValueFrom(this.http.delete(`/api/cursos/${id}`));
      case 'baixar_pdf':
        return this.solicitarDerivado(id, 'pdf');
      case 'baixar_audiolivro':
        return this.solicitarDerivado(id, 'audiolivro');
      default:
        return firstValueFrom(this.http.post(`/api/cursos/${id}/${ROTA_ACAO[acao]}`, {}));
    }
  }

  meus(): Promise<CursoResumo[]> {
    return firstValueFrom(this.http.get<CursoResumo[]>('/api/biblioteca/meus'));
  }

  comunidade(busca?: string): Promise<CursoResumo[]> {
    const params: Record<string, string> = busca?.trim() ? { busca: busca.trim() } : {};
    return firstValueFrom(this.http.get<CursoResumo[]>('/api/biblioteca/comunidade', { params }));
  }

  aula(id: string, tentarDeNovo = false): Promise<Aula> {
    const params: Record<string, string> = tentarDeNovo ? { tentarDeNovo: 'true' } : {};
    return firstValueFrom(this.http.get<Aula>(`/api/aulas/${id}`, { params }));
  }

  concluirAula(id: string): Promise<ResultadoConclusao> {
    return firstValueFrom(this.http.post<ResultadoConclusao>(`/api/aulas/${id}/concluir`, {}));
  }

  audio(aulaId: string, tentarDeNovo = false): Promise<EstadoAudio> {
    const params: Record<string, string> = tentarDeNovo ? { tentarDeNovo: 'true' } : {};
    return firstValueFrom(this.http.get<EstadoAudio>(`/api/aulas/${aulaId}/audio`, { params }));
  }

  derivados(cursoId: string): Promise<Derivados> {
    return firstValueFrom(this.http.get<Derivados>(`/api/cursos/${cursoId}/derivados`));
  }

  solicitarDerivado(cursoId: string, tipo: 'pdf' | 'audiolivro'): Promise<unknown> {
    return firstValueFrom(this.http.post(`/api/cursos/${cursoId}/derivados/${tipo}`, {}));
  }

  certificado(cursoId: string): Promise<EstadoCertificado> {
    return firstValueFrom(this.http.get<EstadoCertificado>(`/api/cursos/${cursoId}/certificado`));
  }

  emitirCertificado(cursoId: string, nomeCompleto?: string): Promise<EstadoCertificado> {
    return firstValueFrom(this.http.post<EstadoCertificado>(`/api/cursos/${cursoId}/certificado`, { nomeCompleto }));
  }

  verificarCertificado(codigo: string): Promise<CertificadoVerificado> {
    return firstValueFrom(this.http.get<CertificadoVerificado>(`/api/certificados/verificar/${encodeURIComponent(codigo)}`));
  }
}

/** "120 min" → "2 h", "45 min" → "45 min". */
export function formatarDuracao(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.round((minutos / 60) * 2) / 2;
  return `${horas.toString().replace('.', ',')} h`;
}

/** "1 curso", "3 cursos", "Nenhum curso". */
export function pluralCursos(n: number): string {
  return n === 0 ? 'Nenhum curso' : n === 1 ? '1 curso' : `${n} cursos`;
}

/** Rótulo de origem: "Plataforma", "Criado por você" ou "Comunidade". */
export function rotuloOrigem(curso: { origem: string; ehDono: boolean }): string {
  return curso.origem === 'plataforma' ? 'Plataforma' : curso.ehDono ? 'Criado por você' : 'Comunidade';
}
