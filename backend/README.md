# CourseAI — Backend

Plataforma de cursos gerados por IA sob demanda. Backend em **.NET 10 + PostgreSQL + Dapper**.

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/PRODUTO.md](docs/PRODUTO.md) | O que o produto faz: papéis, regras, trilha do usuário |
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Stack, estrutura de pastas, fila, API, decisões |
| [docs/GERACAO.md](docs/GERACAO.md) | Núcleo: triagem, roteiro, aulas, blocos, imagens, áudio, orçamento |
| [docs/QUALIDADE.md](docs/QUALIDADE.md) | Rubrica de qualidade e histórico dos experimentos |
| [docs/BANCO.md](docs/BANCO.md) | Modelo de dados |
| [generos/](generos/) | 20 templates de gênero de curso |

O frontend (Angular) fica num repositório separado: `../frontend`.

## Rodando localmente

Pré-requisitos: .NET 10 SDK, Docker e ffmpeg. Opcional: o serviço Kokoro em `../../TTS` (áudio das aulas).

Para subir o ambiente inteiro (banco, Kokoro, API e site) em segundo plano, use `../iniciar.sh` (e `../parar.sh`; logs em `../.logs/`). Só o backend:

```bash
./scripts/dev.sh      # sobe o banco (Docker), o Kokoro (se existir) e a API em http://localhost:5080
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

Modelos, esforço, preços e limites ficam na seção `Ia` do `appsettings.json`. **Configuração atual (08/11/2026): roteiro e revisão em Haiku (`medium`); triagem, aulas, professor e locutor em Haiku (`low`)**, com prompts que dão formato, personagem e ficha ao curso. Um curso completo custa cerca de US$ 0,05 a 0,15 (texto + imagens); ver `docs/QUALIDADE.md`. Cada chamada registra tokens e custo em `uso_ia`:

```bash
docker exec courseai-banco psql -U courseai -d courseai \
  -c "SELECT etapa, modelo, count(*), sum(custo_usd) FROM courseai.uso_ia GROUP BY 1, 2"
```

### Imagens: simulado × OpenAI

Sem chave da OpenAI, as imagens (capa e aulas) são **ilustrações simuladas** em SVG, sem custo. Para imagens reais:

```bash
dotnet user-secrets set "Imagem:ChaveApi" "sk-..." --project src/CourseAi
```

O modelo e a qualidade ficam na seção `Imagem` (padrão: `gpt-image-1-mini`, qualidade `low`, o mais barato). Ajuste `CustoPorImagem` conforme a tabela oficial de preços da OpenAI.

### Áudio: Kokoro

O áudio das aulas é gerado pelo Kokoro local (seção `Tts`; `Tts:Vozes` lista as vozes que o dono pode escolher para o curso) e convertido para Opus com o ffmpeg. Se o Kokoro estiver desligado, o frontend usa a voz do navegador automaticamente.

### Primeiro administrador

Cadastre-se normalmente e promova a conta pelo banco (só na primeira vez):

```bash
docker exec courseai-banco psql -U courseai -d courseai \
  -c "UPDATE courseai.usuario SET papel = 'admin' WHERE email = 'seu@email.com'"
```

Depois disso, o admin ativa assinantes pela API: `PUT /api/admin/usuarios/{id}/plano` com `{"plano":"assinante"}`. O usuário precisa entrar de novo para o plano valer.

## O que já está pronto
- Banco completo (todas as tabelas do `BANCO.md`), migrações automáticas.
- Seed dos 20 gêneros, com validação dos blocos contra o catálogo.
- Contas: cadastro, login, logout, perfil, bloqueio após 5 tentativas (ASP.NET Core Identity + cookie).
- Políticas `PodeGerar` (assinante/admin) e `Admin`.
- Admin: listar usuários e ativar plano.
- **Geração:** triagem (moderação, gênero, palavras-chave, similaridade em 2 estágios) → roteiro → aulas sob demanda em blocos, com saída estruturada, cache de prompt e teto de US$ 1 por curso.
- **Imagens:** capa (com o roteiro) e imagens de aula (com a aula), em fila; a aula aparece na hora e as imagens entram quando ficam prontas.
- **Áudio:** narração da aula derivada dos blocos, Kokoro → Opus (~32 kbps), gerada no primeiro play e reaproveitada.
- **PDF e audiolivro** do curso completo (dono/admin), em fila; o audiolivro junta os áudios das aulas.
- **Certificado:** emissão após 100% (pede o nome completo na primeira vez), PDF com código de verificação e página pública de verificação.
- **Re-gerar** roteiro ou conteúdo (admin, só sem outros inscritos), renovando o orçamento e descartando PDF/audiolivro antigos.
- **Fila:** worker com `SKIP LOCKED`, retry com backoff, recuperação de jobs travados, prioridades (aula aberta > pré-carga > lote).
- **Cursos:** criar (limite de 5/mês), detalhe com ações permitidas, inscrever/desinscrever, publicar (= completar), despublicar, arquivar, completar (admin).
- **Aulas:** abrir (gera sob demanda + pré-carrega a próxima), concluir, progresso e desbloqueio sequencial de módulos.
- **Biblioteca:** meus cursos e comunidade (públicos e completos), com busca.
- **Experiência de estudo:** professor (dúvidas com limite diário), marcações e notas, caderno por curso, locutor para o áudio (ver `docs/PRODUTO.md` §6).
- **Qualidade:** revisor de aulas, experimentos por CLI e Inspecionar (ver `docs/QUALIDADE.md`).

Ainda não implementado: cobrança automática, login social/2FA, armazenamento em nuvem (R2), limpeza de arquivos órfãos, streaming da aula enquanto é escrita.

## Estrutura

```
src/CourseAi/
  Features/       Contas, Admin, Cursos, Aulas, Biblioteca, Certificados, Arquivos, Saude
  Geracao/        Ia (Claude + simulado), Triagem, Roteiro, Aula, Blocos (catálogo + narração), Audio, Generos, Orcamento
  Fila/           FilaJobs, WorkerFila, Handlers/ (roteiro, aula, completar, imagem, áudio, PDF, audiolivro, certificado)
  Infra/          Banco (migrações), Armazenamento (local), Imagem (OpenAI + simulado), Tts (Kokoro + ffmpeg), Pdf (QuestPDF)
tests/CourseAi.Testes/
db/migracoes/
generos/
scripts/dev.sh
```

## Serviços externos locais
- `../../TTS`: serviço Kokoro local (áudio das aulas).
