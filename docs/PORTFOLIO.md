# estudar.ai: texto para portfólio

Textos prontos para Upwork, LinkedIn, Workana e similares. Há uma versão curta (campo de descrição do projeto) e uma longa (para defender o projeto numa conversa ou proposta), em português e em inglês.

---

## 🇧🇷 Português

### Título
**estudar.ai: plataforma de cursos gerados por IA sob demanda (.NET 10 + Angular + Claude)**

### Versão curta (até ~600 caracteres)
Plataforma full-stack que transforma uma frase ("quero aprender sobre motores a combustão") num curso completo: módulos, aulas ilustradas, diagramas, exercícios, narração em áudio, PDF e certificado. Desenhei a arquitetura de IA para o custo cair de US$ 0,60 para cerca de US$ 0,10 por curso: um único roteiro planeja tudo, e um modelo barato escreve cada aula, com um revisor conferindo antes de salvar. Backend em .NET 10 + PostgreSQL (com uma fila de jobs no próprio Postgres), frontend em Angular 22, Claude com saídas estruturadas, geração de imagens e TTS local.

### Versão longa

**O problema.** Cursos online são genéricos e caros de produzir. Quem quer aprender algo específico, como montar uma impressora 3D ou fazer o marketing de um hostel, raramente acha um curso feito para isso.

**O produto.** No estudar.ai a pessoa escreve o que quer aprender e recebe, em poucos minutos, um curso estruturado e ilustrado:
- **Triagem inteligente:** modera o pedido, classifica em 20 gêneros de curso e procura na biblioteca um curso que já cubra o tema, para não pagar duas vezes pelo mesmo conteúdo.
- **Roteiro completo:** público, módulos, missão final, um personagem e um cenário que acompanham o curso todo, além do plano detalhado de cada aula e uma identidade visual própria.
- **Aulas em blocos interativos:** passo a passo, diagramas que se desenham, tabelas comparativas, fórmulas, código com destaque de sintaxe, diálogos e vocabulário com pronúncia, calculadoras, modelos para baixar, checklists e exercícios com gabarito.
- **Ferramentas de estudo:** professor por IA que responde dúvidas sobre a aula aberta, seleção de trechos (marcar, anotar, perguntar, pedir outra explicação), caderno por curso, mapa do curso, modo leitura e narração com destaque acompanhando a leitura.
- **Entregáveis:** PDF estilizado com as cores da capa, audiolivro e certificado com página pública de verificação.
- **Ferramentas de admin:** a tela "Inspecionar" mostra cada chamada de IA, custos por etapa, verificações de regras e os visuais planejados.

**Decisões técnicas que eu defendo:**
1. **Arquitetura de IA guiada por custo.** Quanto mais detalhado o roteiro, menos inteligência as aulas exigem. Uma chamada decide tudo o que precisa da visão do curso inteiro, e as aulas (3 a 20) são escritas pelo modelo mais barato e conferidas por um revisor. Resultado: o custo por curso caiu de US$ 0,60 (Opus) para US$ 0,03–0,15, com teto de orçamento por curso e registro de tokens e custo de cada chamada.
2. **Saídas estruturadas em vez de remendos.** Toda etapa devolve JSON validado por schema, com partes fixas. Quando a IA erra, a correção vai para a estrutura (quem decide o quê, com que contexto), nunca para um regex por cima do texto gerado.
3. **Postgres como infraestrutura inteira.** Dados, fila de jobs (`SKIP LOCKED`, retry com backoff, recuperação de jobs travados, prioridades, idempotência) e busca por similaridade (`pg_trgm`, `unaccent`, full-text). Sem Redis e sem banco vetorial: menos peças para manter.
4. **Qualidade de prompt tratada como engenharia.** Uma CLI de experimentos clona cursos com configurações diferentes de modelo e prompt, e uma rubrica registra os resultados de cada rodada.
5. **Pipeline de mídia.** As imagens são geradas na fila e entram na página quando ficam prontas. Para o áudio, a IA primeiro reescreve a aula para ser ouvida, depois vêm Kokoro (TTS local), ffmpeg e Opus a 32 kbps, com cache. Se o TTS estiver fora do ar, o site usa a voz do navegador.
6. **UX cuidadosa.** Temas claro e escuro a partir de um único arquivo de tokens, View Transitions, animações que respeitam "reduzir movimento" e fallback para tudo o que é externo.

**Stack:** C# / .NET 10, ASP.NET Core, PostgreSQL 16, Dapper, ASP.NET Identity, QuestPDF, Angular 22 (signals, standalone), TypeScript, KaTeX, Mermaid, highlight.js, Claude API (Haiku 5.5, structured outputs, prompt caching), OpenAI Images, Kokoro TTS, ffmpeg, Docker, xUnit.

**Números:** ~9,6 mil linhas de C#, ~8,7 mil de TypeScript/HTML/CSS, 11 migrações SQL, 144 testes automatizados, 20 gêneros de curso e 20 tipos de bloco de aula.

**Meu papel:** produto, arquitetura, backend, frontend, engenharia de prompts e UX, de ponta a ponta.

### Habilidades (tags)
`.NET` `C#` `ASP.NET Core` `PostgreSQL` `Angular` `TypeScript` `AI Integration` `LLM` `Claude API` `Prompt Engineering` `OpenAI API` `Text-to-Speech` `Full-Stack Development` `System Architecture` `SaaS` `EdTech`

---

## 🇺🇸 English

### Title
**estudar.ai: on-demand AI-generated course platform (.NET 10 + Angular + Claude)**

### Short version (~600 characters)
A full-stack platform that turns one sentence ("I want to learn how combustion engines work") into a complete course: modules, illustrated lessons, diagrams, exercises, audio narration, PDF and certificate. I designed the AI architecture to bring the cost down from US$ 0.60 to about US$ 0.10 per course: a single outline call plans everything, and a cheap model writes each lesson, with a reviewer checking it before it's saved. Backend in .NET 10 + PostgreSQL (with a job queue inside Postgres), frontend in Angular 22, Claude with structured outputs, image generation and local TTS.

### Long version

**The problem.** Online courses are generic and expensive to produce. People who want to learn something specific, like building a 3D printer or marketing a hostel, rarely find a course made for that.

**The product.** On estudar.ai, users describe what they want to learn and get a structured, illustrated course within minutes:
- **Smart triage:** moderates the request, classifies it into one of 20 course genres, and checks the library for an existing course on the topic, so the platform never pays twice for the same content.
- **Complete outline:** audience, modules, a final mission, a recurring character and scenario, a detailed plan for every lesson, and a visual identity.
- **Lessons made of interactive blocks:** step-by-step guides, self-drawing diagrams, comparison tables, formulas, syntax-highlighted code, dialogues and vocabulary with pronunciation, calculators, downloadable templates, checklists and practice with answers.
- **Study tools:** an AI tutor that answers questions about the open lesson, text selection (highlight, annotate, ask, re-explain), a per-course notebook, a course map, a reading mode and narration with a follow-along highlight.
- **Deliverables:** a styled PDF using the cover's colors, an audiobook, and a certificate with a public verification page.
- **Admin tooling:** an "Inspect" screen with every AI call, cost per step, rule checks and the planned visuals.

**Technical decisions I stand behind:**
1. **Cost-driven AI architecture.** The more detailed the outline, the less intelligence the lessons need. One call makes every decision that requires a view of the whole course, and the 3–20 lessons are written by the cheapest model and checked by a reviewer. Cost per course went from US$ 0.60 (Opus) to US$ 0.03–0.15, with a per-course budget ceiling and token/cost logging for every call.
2. **Structured outputs, not patches.** Every step returns schema-validated JSON with fixed parts. When the AI gets something wrong, the fix goes into the structure (who decides what, with which context), never into a regex on top of the generated text.
3. **Postgres as the whole infrastructure.** Data, job queue (`SKIP LOCKED`, retries with backoff, recovery of stuck jobs, priorities, idempotency) and similarity search (`pg_trgm`, `unaccent`, full-text). No Redis and no vector database, so there are fewer moving parts.
4. **Prompt quality as engineering.** An experiments CLI clones courses with different model/prompt configurations, and a rubric tracks the results of each round.
5. **Media pipeline.** Images are generated in the queue and appear on the page as they finish. For audio, the AI first rewrites the lesson to be heard, then Kokoro (local TTS) → ffmpeg → 32 kbps Opus, cached. If TTS is down, the app falls back to the browser's voice.
6. **Careful UX.** Light and dark themes from a single design-token file, View Transitions, animations that respect reduced-motion settings, and a fallback for every external service.

**Stack:** C# / .NET 10, ASP.NET Core, PostgreSQL 16, Dapper, ASP.NET Identity, QuestPDF, Angular 22 (signals, standalone), TypeScript, KaTeX, Mermaid, highlight.js, Claude API (Haiku 5.5, structured outputs, prompt caching), OpenAI Images, Kokoro TTS, ffmpeg, Docker, xUnit.

**Numbers:** ~9.6k lines of C#, ~8.7k lines of TypeScript/HTML/CSS, 11 SQL migrations, 144 automated tests, 20 course genres and 20 lesson block types.

**My role:** product, architecture, backend, frontend, prompt engineering and UX, end to end.

### Skills (tags)
`.NET` `C#` `ASP.NET Core` `PostgreSQL` `Angular` `TypeScript` `AI Integration` `LLM` `Claude API` `Prompt Engineering` `OpenAI API` `Text-to-Speech` `Full-Stack Development` `System Architecture` `SaaS` `EdTech`

---

## Prints sugeridos para o Upwork (ordem)

1. `02-library.png`: biblioteca com as capas (melhor capa do projeto)
2. `04-lesson.png`: aula com imagem de abertura
3. `05-lesson-steps-diagram.png`: passo a passo + diagrama
4. `14-ai-tutor.png`: professor por IA respondendo
5. `13-admin-inspect-costs.png`: custos e chamadas de IA (mostra o lado técnico)
6. `08-language-dialogue.png`: curso de idiomas (mostra a variedade de gêneros)
