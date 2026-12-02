# estudar.ai — AI-generated courses on demand

> Type what you want to learn. A few minutes later you have a complete, illustrated course, with modules, lessons, diagrams, practice, narration, a PDF and a certificate, for **about US$ 0.10 of AI cost**.

![Library](docs/screenshots/02-library.png)

**estudar.ai** (codename *CourseAI*) is a full-stack platform that turns a single sentence such as *"I want to learn how combustion engines work"* into a structured course. The text is written by Claude, the illustrations come from an image model, and the narration is a local TTS voice. The product targets Brazilian learners, so the UI and the generated courses are in Portuguese; the screenshots below were translated to English for this README.

| | |
|---|---|
| **Backend** | .NET 10 · ASP.NET Core · PostgreSQL 16 · Dapper · background job queue in Postgres |
| **Frontend** | Angular 22 (standalone components, signals) · KaTeX · Mermaid · highlight.js |
| **AI** | Claude (Haiku 5.5) with structured outputs and prompt caching · gpt-image-1-mini · Kokoro TTS (local) + ffmpeg |
| **Docs** | QuestPDF (course PDF and certificate) · mermaid-cli for diagrams in the PDF |
| **Quality** | 117 backend tests (xUnit) · 27 frontend tests · CLI for prompt experiments with a rubric |
| **Size** | ~9.6k lines of C# · ~8.7k lines of TypeScript/HTML/CSS · 11 SQL migrations |

> This repository used to hold the first MVP (Next.js + Prisma). That version is kept in the tag [`v1-mvp-nextjs`](../../tree/v1-mvp-nextjs). The current version is a full rewrite.

---

## What it does

1. **Ask for a course.** The user writes a request. A *triage* step moderates it, picks one of 20 course genres (languages, finance, technical trades, programming…), and searches the library for a course that already covers it, so the platform doesn't pay twice for the same course.
2. **The AI plans the course.** A single *outline* call designs the whole thing: who it is for, modules, a final mission, a recurring character and scenario, and a detailed plan for every lesson (format, opening, practice, visuals, cover image) plus a visual identity.
3. **Lessons are written on demand.** When the student opens a lesson, a cheap model writes it from the plan and a *reviewer* model checks facts, math and answers before it is saved. The next lesson is pre-loaded in the background.
4. **Rich lesson blocks.** Lessons aren't markdown dumps. They are typed blocks: step-by-step, diagrams that draw themselves, comparison tables, formulas, code with syntax highlighting, dialogues and vocabulary with pronunciation, calculators, templates to download, checklists, practice with hidden answers, summaries.
5. **Study tools.** An AI tutor answers questions about the current lesson (daily limit per plan). Students can select any passage to highlight it, annotate it, ask about it or get it explained another way, and everything goes into a per-course notebook. There is also a course map, a distraction-free reading mode and audio narration with a follow-along highlight.
6. **Deliverables.** A styled course PDF (colors taken from the cover), an audiobook, and a certificate with a public verification page.

## Screenshots

> The app runs in Brazilian Portuguese. These captures come from the real app with every text on the page (UI and AI-generated content) machine-translated to English, so the layout and data are exactly what a user sees.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/01-create-course.png" alt="Create a course from one sentence"><br><sub><b>Create a course from one sentence</b></sub></td>
<td width="50%"><img src="docs/screenshots/03-course-page.png" alt="Course page: modules, progress, PDF and audiobook"><br><sub><b>Course page: modules, progress, PDF and audiobook</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/04-lesson.png" alt="Lesson with an AI-generated opening image"><br><sub><b>Lesson with an AI-generated opening image</b></sub></td>
<td width="50%"><img src="docs/screenshots/05-lesson-steps-diagram.png" alt="Step-by-step block and a self-drawing diagram"><br><sub><b>Step-by-step block and a self-drawing diagram</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/06-lesson-diagram-checklist.png" alt="Diagram and an interactive checklist"><br><sub><b>Diagram and an interactive checklist</b></sub></td>
<td width="50%"><img src="docs/screenshots/07-lesson-practice-summary.png" alt="Tip, practice with hidden answer, and summary"><br><sub><b>Tip, practice with hidden answer, and summary</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/14-ai-tutor.png" alt="AI tutor answering a question about the lesson"><br><sub><b>AI tutor answering a question about the lesson</b></sub></td>
<td width="50%"><img src="docs/screenshots/12-course-map.png" alt="Course map, one module per column"><br><sub><b>Course map, one module per column</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/08-language-dialogue.png" alt="Language course: dialogue with audio per line"><br><sub><b>Language course: dialogue with audio per line</b></sub></td>
<td width="50%"><img src="docs/screenshots/09-language-vocabulary.png" alt="Vocabulary with pronunciation"><br><sub><b>Vocabulary with pronunciation</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/10-comparison-table-diagram.png" alt="Comparison table and diagram (3D printer course)"><br><sub><b>Comparison table and diagram (3D printer course)</b></sub></td>
<td width="50%"><img src="docs/screenshots/11-reading-mode.png" alt="Distraction-free reading mode"><br><sub><b>Distraction-free reading mode</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/13-admin-inspect-costs.png" alt="Admin “Inspect”: AI calls, cost per step, configuration"><br><sub><b>Admin “Inspect”: AI calls, cost per step, configuration</b></sub></td>
<td width="50%"><img src="docs/screenshots/15-course-page-light.png" alt="Light theme"><br><sub><b>Light theme</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/16-lesson-light.png" alt="Lesson in the light theme"><br><sub><b>Lesson in the light theme</b></sub></td>
<td width="50%" align="center"><img src="docs/screenshots/17-mobile-lesson.png" alt="Mobile" width="260"><br><sub><b>Responsive: lesson on a phone</b></sub></td>
</tr>
</table>

Full-resolution files (2x) are in [`docs/screenshots/`](docs/screenshots/).

---

## Engineering highlights

**Cost-driven AI architecture.** *The more detailed the outline, the less intelligence the lessons need.* One planning call makes every decision that needs a view of the whole course. The 3–20 lessons are then written by the cheapest model and checked by a reviewer. A full illustrated course costs **US$ 0.03–0.15** (it was US$ 0.60 with Opus before the redesign). Every call records tokens and cost, and each course has a hard budget ceiling.

**Structured outputs everywhere.** Each AI step returns JSON validated against a schema, with fixed parts (opening → blocks → visuals → practice → summary). Quality problems are fixed in the *architecture* (who decides what, with which context, in which structure), never with regex patches on the model's output.

**Postgres is the whole infrastructure.** Data, job queue (`FOR UPDATE SKIP LOCKED`, retries with exponential backoff, recovery of stuck jobs, priorities: open lesson > pre-load > batch, idempotency keys) and similarity search (`pg_trgm` + `unaccent` + full text). No Redis, no vector DB.

**One process, feature folders.** API and worker run in the same executable, organized by feature with a light CQRS style (one class per command/query, SQL written by hand with Dapper, no MediatR).

**Prompt quality as an engineering process.** A CLI creates and clones experiment courses with different model/prompt configurations. An admin *Inspect* screen shows every request and response, cost per step, deterministic rule checks and the planned visuals for each lesson. The results are logged per round in [`backend/docs/QUALIDADE.md`](backend/docs/QUALIDADE.md).

**Media pipeline.** Images are generated in the queue and appear on the page as they finish. For audio, a "narrator" step rewrites the lesson for the ear (numbers, foreign words, symbols), then Kokoro → ffmpeg → Opus at ~32 kbps, generated on first play and cached. When the TTS service is down, the app falls back to the browser's own voice.

**Polished UX.** Dark and light themes from a single design-token file, View Transitions between screens, blocks that appear as you scroll, diagrams that draw themselves, calculators that count up, and support for *prefers-reduced-motion*.

**Runs without API keys.** Without keys, the app runs in *simulated mode*: the whole flow works with sample content at zero cost.

---

## Repository layout

```
backend/    .NET 10 API + worker   → docs in backend/docs (product, architecture, generation, quality, database)
frontend/   Angular 22 app         → docs in frontend/docs
iniciar.sh  starts everything (Postgres in Docker, Kokoro, API, site) in the background
parar.sh    stops everything
```

The backend and frontend were developed as two separate repositories (GitFlow, `develop` branch). Both histories are merged here.

## Running locally

Requirements: .NET 10 SDK, Node 22 LTS, Docker and ffmpeg. Kokoro TTS is optional.

```bash
./iniciar.sh            # http://localhost:4200  (API on :5080, Postgres on :5444)
./parar.sh
```

AI keys are optional (simulated mode without them). To use the real models:

```bash
cd backend
dotnet user-secrets set "Ia:ChaveApi" "sk-ant-..." --project src/CourseAi      # Claude
dotnet user-secrets set "Imagem:ChaveApi" "sk-..."  --project src/CourseAi      # images
```

More details: [`backend/README.md`](backend/README.md) and [`frontend/README.md`](frontend/README.md).

## Status

The product works end to end on a local environment: generation, study tools, media, PDF, audiobook, certificates and admin tools. Not built yet: automated billing, social login/2FA, cloud storage (the storage interface for S3/R2 is ready), and streaming a lesson while it is being written.
