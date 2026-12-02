# CourseAI — Frontend

Aplicação **Angular 22** da plataforma CourseAI.

- [docs/FRONTEND.md](docs/FRONTEND.md): stack, estrutura, rotas, tokens de design, modo leitura.
- Produto, arquitetura e API: repositório `../backend` (`docs/`).

## Rodando localmente

Pré-requisitos: Node 22 LTS (`nvm use` lê o `.nvmrc`) e o backend rodando em `http://localhost:5080`.

```bash
nvm use
npm install
npm start          # http://localhost:4200 (chamadas /api vão para o backend via proxy.conf.json)
npm run test:ci
npm run build
```

O proxy deixa frontend e API na mesma origem durante o desenvolvimento, então o cookie de sessão funciona sem configurar CORS.

## O que já está pronto
- Tokens de design (`src/styles/tokens.css`) com os temas escuro e claro; estilos base de botões, campos e cartões.
- Transição de fade entre telas (View Transitions) e entrada suave de elementos.
- Sessão: login, cadastro, logout, sessão expirada → volta para o login.
- Roteamento por plano: assinante entra em **Gerar**, free entra na **Biblioteca**.
- **Entrar**, **Gerar** (campo central → triagem → modal de cursos parecidos ou página do curso), **Biblioteca** (Meus cursos · Comunidade com busca), aba lateral **Cursos** (inscritos com progresso, tema, sair).
- **Curso:** acompanha a geração do roteiro, módulos com cadeado, Começar/Continuar, menu Gerenciar com as ações permitidas (publicar, tornar privado, excluir, gerar todas as aulas, sair do curso) e confirmações.
- **Aula:** espera enquanto a IA escreve, blocos renderizados (markdown, passo a passo, código, fórmulas KaTeX, diagramas Mermaid, exercícios interativos, tabelas, atalhos, vocabulário…), concluir e continuar.
- **Modo leitura:** tela cheia, tipografia de leitura, controles que somem sozinhos, Esc para sair.
- **Ouvir:** áudio do Kokoro gerado no servidor ("Preparando áudio…" na primeira vez); se o Kokoro estiver fora do ar, usa a voz do navegador. Velocidade ajustável no modo leitura.
- **Imagens:** capa nos cartões e na página do curso; imagens de aula entram com fade quando ficam prontas.
- **Materiais:** PDF e audiolivro do curso completo (dono/admin), com estado de geração.
- **Certificado:** emissão ao concluir (pede o nome completo na primeira vez), download e página pública `/certificado/:codigo` para verificar a autenticidade.
- **Re-gerar** roteiro ou conteúdo no menu Gerenciar (admin).
- **Professor:** dúvidas sobre a aula com limite diário por plano; respostas podem ir para o caderno.
- **Selecionar um trecho:** marcar, anotar, perguntar ao professor ou pedir outra explicação.
- **Caderno** por curso, **mapa do curso** (um módulo por coluna), blocos interativos (**calculadora**, **modelo** para baixar, passo a passo marcável).
- **Animações:** blocos surgem ao rolar, diagramas e gráficos se desenham, imagem de abertura com zoom lento; tudo respeita "reduzir movimento".
- **Inspecionar** (admin): pedidos e respostas da IA, custos, diagnóstico e visuais planejados de cada aula.

## Estrutura

```
src/
  styles/tokens.css     única fonte de cores, tempos, sombras, raios, espaçamentos
  styles.css            base + componentes visuais globais
  app/
    core/               api (erros), auth (sessão, guards, interceptor), tema
    features/           entrar, layout (shell + aba), gerar, biblioteca, curso, aula, leitura, caderno, certificado, inspecionar
    shared/blocos/      renderização dos blocos da aula, interativos e narração
```
