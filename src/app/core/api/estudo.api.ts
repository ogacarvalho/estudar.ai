import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AulaNoCaderno, Duvida, EstudoAula, LimiteDuvidas, Marcacao, ModoDuvida } from './modelos';

export interface NovaMarcacao {
  bloco: number;
  trecho: string;
  ocorrencia: number;
  nota?: string | null;
}

/** Marca-texto, notas, professor e caderno. */
@Injectable({ providedIn: 'root' })
export class EstudoApi {
  private readonly http = inject(HttpClient);

  estudo(aulaId: string): Promise<EstudoAula> {
    return firstValueFrom(this.http.get<EstudoAula>(`/api/aulas/${aulaId}/estudo`));
  }

  marcar(aulaId: string, marcacao: NovaMarcacao): Promise<Marcacao> {
    return firstValueFrom(this.http.post<Marcacao>(`/api/aulas/${aulaId}/marcacoes`, marcacao));
  }

  atualizarNota(id: string, nota: string | null): Promise<Marcacao> {
    return firstValueFrom(this.http.patch<Marcacao>(`/api/marcacoes/${id}`, { nota }));
  }

  apagarMarcacao(id: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(`/api/marcacoes/${id}`));
  }

  perguntar(aulaId: string, modo: ModoDuvida, trecho: string | null, pergunta: string | null): Promise<{ duvida: Duvida; limite: LimiteDuvidas }> {
    return firstValueFrom(this.http.post<{ duvida: Duvida; limite: LimiteDuvidas }>(`/api/aulas/${aulaId}/duvidas`, { modo, trecho, pergunta }));
  }

  guardarDuvida(id: string, guardada: boolean): Promise<unknown> {
    return firstValueFrom(this.http.patch(`/api/duvidas/${id}`, { guardada }));
  }

  caderno(cursoId: string): Promise<{ aulas: AulaNoCaderno[] }> {
    return firstValueFrom(this.http.get<{ aulas: AulaNoCaderno[] }>(`/api/cursos/${cursoId}/caderno`));
  }
}
