# Arquitetura — CourseAI (MVP fase 2)

Atualizado em: 2026-11-08

## 1. Princípios

1. **Simples para um desenvolvedor pleno manter.** Nada de abstração "para o futuro".
2. **Um processo no backend**: API + worker no mesmo executável.
3. **Postgres é tudo**: dados, fila de jobs e busca de similaridade. Sem Redis, sem banco vetorial.
4. **Local primeiro, nuvem por configuração**: armazenamento, TTS e banco rodam local; interfaces prontas para trocar.
5. **Bibliotecas locais e gratuitas** sempre que possível; serviço pago só quando o valor justificar (IA de texto e imagem).

## 2. Visão geral

```
┌──────────────────────┐        HTTPS/JSON        ┌───────────────────────────────────────┐
│  Frontend (Angular)  │ ───────────────────────▶ │  Backend (ASP.NET Core, 1 processo)   │
│  repositório próprio │ ◀─────────────────────── │  repositório próprio                  │
└──────────────────────┘                          │                                       │
                                                  │  Controllers ─▶ Features (CQRS leve)  │
                                                  │                    │                  │
                                                  │  Worker (BackgroundService) ─┐        │
                                                  └────────────┬─────────────────┼────────┘
                                                               │                 │
                     ┌──────────────┬──────────────────────────┼─────────┬───────┴─────────┐
                     ▼              ▼                          ▼         ▼                 ▼
               PostgreSQL     Armazenamento            Claude API   API de imagem    Kokoro TTS
             (dados + fila)   (local → R2/S3)                                       (serviço local)
```

## 3. Backend

### 3.1 Stack

| Item | Escolha |
|---|---|
| Runtime | **.NET 10 (LTS)**. O .NET 8 instalado sai de suporte em 10/11/2026. |
| Web | ASP.NET Core com **Controllers** |
| Banco | PostgreSQL 16+ com extensões `pg_trgm` e `unaccent` |
| Acesso a dados | **Dapper** + `Npgsql` (SQL escrito à mão) |
| Migrações | Scripts SQL versionados (`db/migracoes/NNNN_nome.sql`), aplicados na subida por um executor simples (ou DbUp) |
| Autenticação | **ASP.NET Core Identity** com armazenamento em Dapper, cookie de sessão. Já traz hash de senha, bloqueio, 2FA e login externo para depois |
| Validação | FluentValidation |
| IA de texto | SDK oficial da Anthropic para C# |
| IA de imagem | Cliente HTTP atrás de `IGeradorImagem` |
| PDF / certificado | QuestPDF (licença gratuita para faturamento < US$ 1 mi/ano); fontes Noto Serif e Noto Sans Mono em `fontes/`; diagramas do PDF pelo mermaid-cli (`ferramentas/mermaid`, usa o Chrome do sistema); ffmpeg recorta e comprime as imagens do PDF e lê as cores da capa |
| Áudio | Kokoro via HTTP (`../TTS`) + ffmpeg (conversão para Opus e concatenação) |
| Logs | `ILogger` com saída estruturada (JSON) |
| Testes | xUnit, um projeto |

### 3.2 Estrutura de pastas

Um projeto web + um projeto de testes. Organização **por feature**: tudo de um assunto fica junto.

```
backend/
  CourseAi.sln
  src/CourseAi/
    Program.cs
    appsettings.json
    Features/
      Contas/          login, cadastro, perfil, nome para certificado
      Cursos/          criar (triagem), detalhe, publicar, arquivar, re-gerar, completar
      Biblioteca/      meus cursos, comunidade, busca
      Aulas/           abrir aula, conteúdo, concluir aula, áudio
      Inscricoes/      inscrever, desinscrever, progresso
      Certificados/    emitir, baixar, verificar (público)
      Derivados/       PDF, audiolivro
      Admin/           ações administrativas
    Geracao/
      Triagem/         prompt + similaridade
      Roteiro/         prompt + schema
      Aula/            prompt + schema + validação de blocos
      Blocos/          catálogo de blocos e narração derivada
      Generos/         leitura dos templates
      Orcamento/       controle de custo por curso
      Professor/       dúvidas do aluno (prompt + serviço)
      Audio/           locutor (reescreve a aula para ouvir) + narração
      Diagnostico/     verificação determinística das regras dos prompts
      Experimentos/    CLI de experimentos de qualidade
      Ia/              ClienteClaude, simulado e registro de chamadas
    Fila/
      WorkerFila.cs    BackgroundService: SKIP LOCKED, retry com backoff, timeout de lock
      Handlers/        um handler por tipo de job
    Infra/
      Banco/           fábrica de conexão, executor de migrações
      Armazenamento/   IArmazenamento → ArmazenamentoLocal (depois ArmazenamentoS3)
      Imagem/          IGeradorImagem → GeradorImagemOpenAi (trocável)
      Tts/             ClienteKokoro, ffmpeg
      Pdf/             documentos QuestPDF (PDF do curso: GeradorPdfCurso + PaletaCurso + DesenhistaMermaid)
  tests/CourseAi.Testes/
  db/migracoes/
  generos/             templates de gênero (seed)
  docs/
```

### 3.3 Padrão de uma feature ("CQRS leve")

- Uma classe por **comando** (muda estado) ou **consulta** (só lê), com um método `Executar`.
- Sem MediatR: o controller recebe a classe por injeção de dependência e chama direto.
- O SQL fica dentro da própria classe ou num `.sql` ao lado.
- Regras de negócio puras (desbloqueio de módulo, progresso, permissões por papel) em classes estáticas pequenas e testáveis.

```csharp
// Features/Inscricoes/ConcluirAula.cs
public sealed class ConcluirAula(IDbConnectionFactory db)
{
    public async Task<Resultado> Executar(Guid usuarioId, Guid aulaId) { ... }
}
```

### 3.4 Fila (worker)

- Tabela `job` no Postgres; o worker pega o próximo com `FOR UPDATE SKIP LOCKED`.
- Retry com backoff exponencial; `max_tentativas` por tipo.
- Jobs presos em `executando` além do timeout voltam para `pendente`.
- Idempotência por `chave_idempotencia` única (ex.: `gerar_aula:<aula_id>:<versao>`).
- Concorrência configurável por tipo (ex.: 4 aulas e 2 imagens em paralelo).
- Por estar no mesmo processo, dá para separar o worker num executável próprio depois, sem mudar código, se a carga pedir.

### 3.5 Autorização

Política central `PermissoesCurso` que responde, para `(usuário, curso)`, o que é permitido: ver, inscrever, publicar, arquivar, re-gerar, completar, baixar PDF/áudio. O frontend recebe essa lista pronta em cada curso (`acoes: [...]`) e só desenha os botões permitidos. Assim a regra fica num lugar só.

### 3.6 API (rascunho)

| Método | Rota | Quem |
|---|---|---|
| POST | `/api/contas/cadastro` · `/login` · `/logout` | todos |
| GET | `/api/contas/eu` | logado |
| PUT | `/api/contas/eu` (nome para certificado, tema) | logado |
| POST | `/api/cursos` (triagem → sugestões **ou** curso criado) | assinante |
| GET | `/api/cursos/{id}` (curso + módulos + aulas + progresso + `acoes`) | logado |
| POST | `/api/cursos/{id}/publicar` · `/despublicar` | dono |
| DELETE | `/api/cursos/{id}` (arquiva) | dono sem inscritos / admin |
| POST | `/api/cursos/{id}/regerar-roteiro` · `/regerar-conteudo` · `/completar` | admin |
| GET | `/api/biblioteca/meus` · `/comunidade?busca=&genero=` | logado |
| POST/DELETE | `/api/cursos/{id}/inscricao` | logado |
| GET | `/api/aulas/{id}` (conteúdo; se não existe, enfileira e devolve `gerando`) | inscrito |
| POST | `/api/aulas/{id}/concluir` | inscrito |
| GET | `/api/aulas/{id}/audio` (gera na primeira vez) | inscrito |
| GET | `/api/aulas/{id}/ouvir/{bloco}/{item}` (áudio da `leitura` de uma palavra ou fala) | inscrito |
| GET | `/api/vozes` e `/api/vozes/{id}/amostra` (vozes da narração e amostra de cada) | logado |
| PUT | `/api/cursos/{id}/voz` (voz da narração; ação `escolher_voz`, antes do primeiro áudio) | gestor |
| POST | `/api/aulas/{id}/duvidas` (professor; "explicar de outro jeito") · `/marcacoes` | inscrito |
| GET | `/api/cursos/{id}/caderno` | inscrito |
| PATCH/DELETE | `/api/marcacoes/{id}` · PATCH `/api/duvidas/{id}` (guardar no caderno) | autor |
| POST | `/api/cursos/{id}/pdf` · `/audiolivro` (enfileira) | dono / admin |
| GET | `/api/certificados/{id}` (download) | dono do certificado |
| GET | `/api/certificados/verificar/{codigo}` | público |
| GET | `/api/arquivos/{id}` (imagens, áudios, PDFs; PDF, audiolivro e certificado baixam com o título do curso no nome) | conforme permissão |
| GET | `/api/admin/cursos/{id}/inspecao` · `/exportar` · `/pedido-roteiro` | admin (Inspecionar) |
| GET | `/api/admin/chamadas-ia/{id}` · `/api/admin/aulas/{id}/pedido` | admin (Inspecionar) |

### 3.7 Inspecionar (depuração, só admin)

- Todo `IClienteIa` é envolvido pelo `ClienteIaRegistrado`, que grava cada chamada completa em `chamada_ia` (system, mensagem, schema, resposta bruta, tokens, custo, erro), inclusive as que falham. Gravar nunca derruba a geração.
- Os pedidos são montados por `PromptRoteiro.Chamada` e `PromptAula.Chamada`, usados pelos handlers **e** pela inspeção: o "pedido montado agora" é idêntico ao que seria enviado.
- `DiagnosticoGeracao` verifica, de forma determinística, as regras dos prompts (tamanho do curso, palavras por aula, resumo no fim, blocos planejados ausentes, mídia, blocos descartados…).
- A tela fica em `/curso/:id/inspecionar` (menu Gerenciar → Inspecionar).

O frontend acompanha jobs fazendo polling leve no próprio recurso (ex.: `GET /api/aulas/{id}` até sair de `gerando`). Não é preciso WebSocket no MVP.

## 4. Frontend

Repositório próprio. Detalhes em `frontend/docs/FRONTEND.md`.

- **Angular** (versão estável atual), componentes standalone, serviços + signals. Sem NgRx.
- Estrutura `core/` (serviços, interceptors, guards), `shared/` (componentes de bloco, UI base), `features/` (gerar, biblioteca, curso, aula, leitura, conta).
- **Um componente por tipo de bloco**, reaproveitado na tela normal e no modo leitura.
- Mermaid para diagramas e KaTeX para fórmulas, carregados só quando a aula usa esses blocos.
- **Tokens de design** em variáveis CSS num único arquivo: cores dos dois temas, tempos e curvas de transição, sombras, raios, espaçamentos, tipografia.

## 5. Ambiente local

| Serviço | Porta sugerida |
|---|---|
| Backend | 5080 |
| Frontend | 4200 |
| PostgreSQL (Docker, volume persistente) | 5444 |
| Kokoro | 8880 |

Pré-requisitos a instalar: **.NET 10 SDK**, **Node 22 LTS** (o Node 18 instalado não é suportado pelo Angular atual), Docker e ffmpeg. Para os diagramas do PDF: `cd backend/ferramentas/mermaid && PUPPETEER_SKIP_DOWNLOAD=1 npm install` (o `puppeteer.json` aponta o Chrome/Chromium do sistema; sem isso, o PDF mostra só a legenda do diagrama). Para gerar o PDF de um curso direto num arquivo, sem fila: `dotnet run --project src/CourseAi -- pdf <cursoId> <saida.pdf>`.

## 6. Deploy (quando sair do local)

- Um VPS pequeno: backend + Postgres + Kokoro (Docker Compose); frontend como arquivos estáticos servidos pelo próprio backend ou por um CDN.
- Arquivos no Cloudflare R2 (sem custo de tráfego de saída), trocando `ArmazenamentoLocal` por `ArmazenamentoS3`.
- Cloudflare Tunnel, como já é usado hoje, ou proxy reverso no VPS.

## 7. Decisões registradas

| Decisão | Motivo |
|---|---|
| Recomeçar do zero em .NET | Stack de especialidade do dono; o código antigo replicava complexidade que o produto novo dispensa |
| Backend e frontend em repositórios separados | Pedido do dono |
| Sem SEO no MVP | Catálogo atrás de login; Angular SPA clássico |
| Publicar = completar | Usuário Free não gera custo; curso público sempre completo |
| Gêneros como dados | Novo gênero sem código |
| Hierarquia curso → módulo → aula | Remove a camada de subetapas |
| Teto de US$ 1 por curso, medido | Margem garantida no plano de R$ 99 |
| Cobrança manual no MVP | Validar antes de integrar gateway |
