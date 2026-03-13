# GitFlow Basico (main, develop, feature)

Este projeto adota um fluxo GitFlow simplificado para desenvolvimento diario.

## Branches oficiais

- `main`: branch de producao (sempre estavel).
- `develop`: branch de integracao (homologacao/staging).
- `feature/*`: branches de trabalho para novas funcionalidades.

## Regras de fluxo

- Nunca desenvolver direto em `main` nem em `develop`.
- Toda feature nasce de `develop`.
- Toda feature volta para `develop` via Pull Request.
- `main` so recebe mudancas vindas de `develop` via Pull Request.

Resumo visual:

`feature/nome-da-feature -> develop -> main`

## Convencao de nomes

- `feature/login-social`
- `feature/melhorar-geracao-aula`

Padrao recomendado: minusculo, hifen, sem espacos e sem acentos.

## Passo a passo de desenvolvimento

1. Atualize a base local:

```bash
git checkout develop
git pull origin develop
```

2. Crie sua feature a partir de `develop`:

```bash
git checkout -b feature/minha-feature
```

3. Desenvolva, rode testes e faça commits pequenos:

```bash
npm test
git add .
git commit -m "feat: descricao objetiva da mudanca"
```

4. Publique a branch:

```bash
git push -u origin feature/minha-feature
```

5. Abra Pull Request:
- `base`: `develop`
- `compare`: `feature/minha-feature`

6. Apos aprovacao e CI verde, faça merge no GitHub.

## Release para producao

Quando quiser publicar:

1. Abra PR de `develop` para `main`.
2. Aguarde revisao e CI.
3. Faça merge.
4. (Opcional) crie tag de versao:

```bash
git checkout main
git pull origin main
git tag -a v0.1.0 -m "release v0.1.0"
git push origin v0.1.0
```

## Como forcar o fluxo correto

Este repositorio possui workflow para validar o destino do PR:

- `feature/*` so pode abrir PR para `develop`.
- `develop` so pode abrir PR para `main`.

Para tornar isso efetivo, configure protecao de branch no GitHub:

1. `Settings -> Branches -> Add rule` para `main`:
- Require a pull request before merging.
- Require status checks to pass before merging.
- Selecione checks: `ci` e `gitflow-guard`.
- Restrict who can push (opcional e recomendado).

2. Repita para `develop`:
- Require a pull request before merging.
- Require status checks to pass before merging.
- Selecione checks: `ci` e `gitflow-guard`.
- Restrict who can push (opcional e recomendado).

Sem branch protection, as regras ficam apenas como recomendacao.

## Politica minima de PR

- 1 aprovacao obrigatoria.
- CI verde antes do merge.
- Sem merge de PR com conflitos.
- Preferir squash merge para manter historico limpo.
