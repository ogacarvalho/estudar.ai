import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Acao, Aula, CursoDetalhe, CursoResumo, ResultadoConclusao, ResultadoCriacao } from './modelos';

const ROTA_ACAO: Record<Exclude<Acao, 'inscrever' | 'desinscrever' | 'arquivar'>, string> = {
  publicar: 'publicar',
  despublicar: 'despublicar',
  completar: 'completar',
};

/** Cursos, aulas e biblioteca. */
@Injectable({ providedIn: 'root' })
export class CursosApi {
  private readonly http = inject(HttpClient);

  criar(pedido: string): Promise<ResultadoCriacao> {
    return firstValueFrom(this.http.post<ResultadoCriacao>('/api/cursos', { pedido }));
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

  aula(id: string): Promise<Aula> {
    return firstValueFrom(this.http.get<Aula>(`/api/aulas/${id}`));
  }

  concluirAula(id: string): Promise<ResultadoConclusao> {
    return firstValueFrom(this.http.post<ResultadoConclusao>(`/api/aulas/${id}/concluir`, {}));
  }
}

/** "120 min" → "2 h", "45 min" → "45 min". */
export function formatarDuracao(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.round((minutos / 60) * 2) / 2;
  return `${horas.toString().replace('.', ',')} h`;
}
