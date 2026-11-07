import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { CursosApi } from '../../core/api/cursos.api';
import { CertificadoVerificado } from '../../core/api/modelos';

/** Página pública (sem login) que confirma a autenticidade de um certificado pelo código. */
@Component({
  selector: 'app-verificar-certificado',
  imports: [DatePipe],
  template: `
    <main class="pagina verificar">
      <div class="caixa surgir">
        <div class="marca"><span class="ponto"></span><strong>CourseAI</strong></div>

        @if (certificado(); as c) {
          <div class="selo">✓ Certificado autêntico</div>
          <h1>{{ c.nomeAluno }}</h1>
          <p class="texto-suave">concluiu o curso</p>
          <h2>{{ c.tituloCurso }}</h2>
          <dl>
            <div><dt>Carga horária</dt><dd>{{ c.horas }} h</dd></div>
            <div><dt>Emitido em</dt><dd>{{ c.emitidoEm | date: 'longDate' : undefined : 'pt-BR' }}</dd></div>
            <div><dt>Código</dt><dd>{{ c.codigo }}</dd></div>
          </dl>
          @if (c.temas.length > 0) {
            <p class="texto-suave temas">Temas: {{ c.temas.join(' · ') }}</p>
          }
          <p class="rodape">Certificado livre emitido pela CourseAI, sem reconhecimento oficial de instituição de ensino.</p>
        } @else if (naoEncontrado()) {
          <h1>Certificado não encontrado</h1>
          <p class="texto-suave">Confira o código impresso no certificado: <strong>{{ codigo() }}</strong></p>
        } @else {
          <p class="texto-suave">Verificando…</p>
        }
      </div>
    </main>
  `,
  styles: `
    .verificar { display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; }
    .caixa {
      display: grid;
      justify-items: center;
      gap: var(--esp-3);
      width: min(560px, 100%);
      padding: var(--esp-10) var(--esp-8);
      border: 1px solid var(--cor-borda);
      border-radius: var(--raio-xl);
      background: var(--cor-superficie);
      box-shadow: var(--sombra-destaque);
      text-align: center;
    }
    .marca { display: flex; align-items: center; gap: var(--esp-2); margin-bottom: var(--esp-4); font-size: var(--texto-sm); }
    .rodape { margin-top: var(--esp-6); padding-top: var(--esp-4); border-top: 1px solid var(--cor-borda); font-size: var(--texto-xs); color: var(--cor-texto-fraco); width: 100%; }
    .ponto { width: 10px; height: 10px; border-radius: var(--raio-total); background: var(--cor-acao); }
    .selo { padding: var(--esp-1) var(--esp-3); border-radius: var(--raio-total); border: 1px solid var(--cor-acao-borda); background: var(--cor-acao-fundo); color: var(--cor-acao-texto); font-size: var(--texto-sm); font-weight: var(--peso-medio); }
    h1 { font-size: var(--texto-2xl); }
    h2 { font-size: var(--texto-lg); }
    dl { display: flex; gap: var(--esp-8); margin: var(--esp-6) 0 0; flex-wrap: wrap; justify-content: center; }
    dt { font-size: var(--texto-xs); color: var(--cor-texto-suave); }
    dd { margin: 0; font-weight: var(--peso-medio); }
    .temas { font-size: var(--texto-sm); }
  `,
})
export class VerificarCertificado {
  private readonly api = inject(CursosApi);
  readonly codigo = input.required<string>();
  readonly certificado = signal<CertificadoVerificado | null>(null);
  readonly naoEncontrado = signal(false);

  constructor() {
    effect(() => void this.verificar(this.codigo()));
  }

  private async verificar(codigo: string): Promise<void> {
    try {
      this.certificado.set(await this.api.verificarCertificado(codigo));
    } catch {
      this.naoEncontrado.set(true);
    }
  }
}
