import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { mensagensDeErro } from '../../core/api/erros';
import { SessaoService } from '../../core/auth/sessao.service';

type Modo = 'entrar' | 'cadastrar';

@Component({
  selector: 'app-entrar',
  imports: [ReactiveFormsModule],
  templateUrl: './entrar.html',
  styleUrl: './entrar.css',
})
export class Entrar {
  private readonly sessao = inject(SessaoService);
  private readonly router = inject(Router);

  readonly modo = signal<Modo>('entrar');
  readonly enviando = signal(false);
  readonly erros = signal<string[]>([]);

  readonly form = inject(FormBuilder).nonNullable.group({
    nome: [''],
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required, Validators.minLength(8)]],
  });

  alternarModo(): void {
    this.modo.update((m) => (m === 'entrar' ? 'cadastrar' : 'entrar'));
    this.erros.set([]);
  }

  async enviar(): Promise<void> {
    const { nome, email, senha } = this.form.getRawValue();
    if (this.modo() === 'cadastrar' && !nome.trim()) {
      this.erros.set(['Informe seu nome.']);
      return;
    }
    if (this.form.invalid) {
      this.erros.set(['Informe um e-mail válido e uma senha com pelo menos 8 caracteres.']);
      return;
    }

    this.enviando.set(true);
    this.erros.set([]);
    try {
      if (this.modo() === 'entrar') await this.sessao.entrar(email, senha);
      else await this.sessao.cadastrar(nome, email, senha);
      await this.router.navigateByUrl(this.sessao.rotaInicial());
    } catch (erro) {
      this.erros.set(mensagensDeErro(erro));
    } finally {
      this.enviando.set(false);
    }
  }
}
