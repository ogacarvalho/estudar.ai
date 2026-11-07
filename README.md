# CourseAI — Backend

Plataforma de cursos gerados por IA sob demanda. Backend em **.NET 10 + PostgreSQL + Dapper**.

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/PRODUTO.md](docs/PRODUTO.md) | O que o produto faz: papéis, regras, trilha do usuário |
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Stack, estrutura de pastas, fila, API, decisões |
| [docs/GERACAO.md](docs/GERACAO.md) | Núcleo: triagem, roteiro, aulas, blocos, imagens, áudio, orçamento |
| [docs/BANCO.md](docs/BANCO.md) | Modelo de dados |
| [generos/](generos/) | 20 templates de gênero de curso |

O frontend (Angular) fica num repositório separado: `../frontend`.

## Rodando localmente

Pré-requisitos: .NET 10 SDK e Docker.

```bash
./scripts/dev.sh      # sobe o banco (Docker) e a API em http://localhost:5080 com recarga automática
dotnet test           # testes
```

Na subida, a API:
1. aplica as migrações pendentes de `db/migracoes/` (cada uma numa transação);
2. sincroniza a tabela `genero` com os arquivos de `generos/`;
3. inicia o worker da fila (roteiros e aulas são gerados em segundo plano).

Teste rápido: `curl localhost:5080/api/saude` → `{"status":"ok","generosAtivos":20}`

### IA: modo simulado × Claude

Sem chave configurada, a API roda em **modo simulado**: o fluxo inteiro funciona (triagem, roteiro, aulas, progresso, publicação), mas o conteúdo é de exemplo e o custo é zero. O log avisa na subida: `IA em modo SIMULADO`.

Para usar o Claude de verdade:

1. Crie a chave em **https://platform.claude.com** (Claude Console) → *API Keys* → *Create Key*. A API é pré-paga: adicione créditos em *Billing* antes de usar.
2. Guarde a chave **fora do código**, com o user-secrets do .NET (fica em `~/.microsoft/usersecrets/`, nunca vai para o git):
   ```bash
   dotnet user-secrets set "Ia:ChaveApi" "sk-ant-..." --project src/CourseAi
   ```
   Alternativa: variável de ambiente `ANTHROPIC_API_KEY`.
3. Reinicie a API. O log passa a mostrar `IA: Claude (triagem …, roteiro …, aula …)`.

Modelos, preços e limites ficam na seção `Ia` do `appsettings.json`. Cada chamada registra tokens e custo em `uso_ia`:

```bash
docker exec courseai-v2-banco psql -U courseai -d courseai \
  -c "SELECT etapa, modelo, count(*), sum(custo_usd) FROM courseai.uso_ia GROUP BY 1, 2"
```

### Primeiro administrador

Cadastre-se normalmente e promova a conta pelo banco (só na primeira vez):

```bash
docker exec courseai-v2-banco psql -U courseai -d courseai \
  -c "UPDATE courseai.usuario SET papel = 'admin' WHERE email = 'seu@email.com'"
```

Depois disso, o admin ativa assinantes pela API: `PUT /api/admin/usuarios/{id}/plano` com `{"plano":"assinante"}`. O usuário precisa entrar de novo para o plano valer.

## O que já está pronto
- Banco completo (todas as tabelas do `BANCO.md`), migrações automáticas.
- Seed dos 20 gêneros, com validação dos blocos contra o catálogo.
- Contas: cadastro, login, logout, perfil, bloqueio após 5 tentativas (ASP.NET Core Identity + cookie).
- Políticas `PodeGerar` (assinante/admin) e `Admin`.
- Admin: listar usuários e ativar plano.
- **Geração:** triagem (moderação, gênero, palavras-chave, similaridade em 2 estágios) → roteiro (Opus) → aulas sob demanda em blocos (Haiku), com saída estruturada, cache de prompt e teto de US$ 1 por curso.
- **Fila:** worker com `SKIP LOCKED`, retry com backoff, recuperação de jobs travados, prioridades (aula aberta > pré-carga > lote).
- **Cursos:** criar (limite de 5/mês), detalhe com ações permitidas, inscrever/desinscrever, publicar (= completar), despublicar, arquivar, completar (admin).
- **Aulas:** abrir (gera sob demanda + pré-carrega a próxima), concluir, progresso e desbloqueio sequencial de módulos.
- **Biblioteca:** meus cursos e comunidade (públicos e completos), com busca.

Ainda não implementado (próximas fases): imagens de IA, áudio com Kokoro, PDF, audiolivro, certificado, re-gerar roteiro/conteúdo.

## Estrutura

```
src/CourseAi/
  Features/       Contas, Admin, Cursos, Aulas, Biblioteca, Saude
  Geracao/        Ia (Claude + simulado), Triagem, Roteiro, Aula, Blocos, Generos, Orcamento
  Fila/           FilaJobs, WorkerFila, Handlers/ (roteiro, aula, completar)
  Infra/Banco/    executor de migrações
tests/CourseAi.Testes/
db/migracoes/
generos/
scripts/dev.sh
```

## Referências (somente consulta)
- `../../course.ai`: MVP em Next.js (fluxo de UX, prompts, worker, TTS).
- `../../prototipo`: réplica anterior em .NET 8 + Angular (modo leitura, serviços de TTS).
- `../../TTS`: serviço Kokoro local.
