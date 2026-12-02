# Frontend — CourseAI (MVP fase 2)

Atualizado em: 2026-11-09

Produto e regras: ver `../backend/docs/PRODUTO.md`.

## 1. Stack
- **Angular 22**, sem zone.js, componentes standalone, serviços + signals.
- Sem NgRx nem bibliotecas de componentes pesadas: UI própria, mínima.
- Mermaid (diagramas) e KaTeX (fórmulas) carregados sob demanda (lazy import) só quando a aula usa esses blocos.
- Node 22 LTS.

## 2. Estrutura

```
src/app/
  core/
    api/            cliente HTTP por recurso (contas, cursos, biblioteca, aulas…)
    auth/           sessão, guards por papel (free / assinante / admin), interceptor
    tema/           serviço de tema (escuro / claro) persistido no perfil
  shared/
    ui/             botão, campo, modal, aba lateral, barra de progresso, skeleton
    blocos/         um componente por tipo de bloco + <app-blocos> que renderiza a lista
    animacoes/      animações padrão (fade, deslize) baseadas nos tokens
  features/
    entrar/         login e cadastro
    gerar/          campo central estilo Google + modal de cursos parecidos
    biblioteca/     Meus cursos · Comunidade
    curso/          visão do curso: módulos, progresso, Iniciar/Continuar, gerenciar (escolher-voz: voz da narração com amostras)
    aula/           aula com blocos, concluir, ouvir
    leitura/        modo leitura em tela cheia
    caderno/        caderno do curso: marcações, notas e respostas do professor
    inspecionar/    depuração da geração (admin)
    certificado/    emissão (pede nome completo) e verificação pública
  styles/
    tokens.css      ÚNICA fonte de cores, tempos, sombras, raios, espaçamentos, tipografia
```

## 3. Rotas

| Rota | Tela | Acesso |
|---|---|---|
| `/entrar` | Login / cadastro | público |
| `/gerar` | Gerar curso (página inicial do assinante) | assinante |
| `/biblioteca` | Meus cursos · Comunidade (página inicial do free) | logado |
| `/curso/:id` | Visão do curso | logado |
| `/curso/:id/inspecionar` | Inspecionar (depuração: prompts, respostas, diagnóstico, fila) | admin |
| `/curso/:id/aula/:aulaId` | Aula | inscrito |
| `/curso/:id/aula/:aulaId/leitura` | Modo leitura | inscrito |
| `/certificado/:codigo` | Verificação de certificado | público |

A aba lateral "Cursos" é um componente do layout, presente em todas as telas logadas.

## 4. Tokens de design

Tudo o que é visual sai de `styles/tokens.css`. Nenhum componente usa cor, duração ou sombra "solta".

```css
:root {
  /* Marca */
  --cor-acao: #10b981;            /* verde esmeralda: botões de ação e detalhes */
  --cor-acao-hover: #059669;
  --cor-acao-texto: #ffffff;

  /* Tipografia */
  --fonte-base: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  --fonte-leitura: "Literata", Georgia, serif;   /* modo leitura */
  --texto-xs: 0.75rem; --texto-sm: 0.875rem; --texto-md: 1rem;
  --texto-lg: 1.25rem; --texto-xl: 1.75rem; --texto-leitura: 1.375rem;
  --altura-linha-leitura: 1.75;

  /* Espaçamento (escala de 4px) */
  --esp-1: 4px; --esp-2: 8px; --esp-3: 12px; --esp-4: 16px;
  --esp-6: 24px; --esp-8: 32px; --esp-12: 48px; --esp-16: 64px;

  /* Raios */
  --raio-sm: 8px; --raio-md: 14px; --raio-lg: 22px; --raio-total: 999px;

  /* Movimento */
  --duracao-rapida: 150ms;
  --duracao-padrao: 250ms;
  --duracao-lenta: 400ms;
  --curva-padrao: cubic-bezier(0.2, 0, 0, 1);
  --curva-saida: cubic-bezier(0.4, 0, 1, 1);
}

[data-tema="escuro"] {
  --cor-fundo: #18181b;           /* cinza escuro */
  --cor-superficie: #232327;
  --cor-superficie-elevada: #2c2c31;
  --cor-borda: #34343a;
  --cor-texto: #f4f4f5;
  --cor-texto-suave: #a1a1aa;
  --sombra-sm: 0 1px 2px rgb(0 0 0 / 0.4);
  --sombra-md: 0 8px 24px rgb(0 0 0 / 0.45);
  --sombra-lg: 0 24px 64px rgb(0 0 0 / 0.55);
}

[data-tema="claro"] {
  --cor-fundo: #f7f9fa;           /* branco gelo */
  --cor-superficie: #ffffff;
  --cor-superficie-elevada: #ffffff;
  --cor-borda: #e4e7eb;
  --cor-texto: #18181b;
  --cor-texto-suave: #6b7280;
  --sombra-sm: 0 1px 2px rgb(16 24 40 / 0.06);
  --sombra-md: 0 8px 24px rgb(16 24 40 / 0.08);
  --sombra-lg: 0 24px 64px rgb(16 24 40 / 0.12);
}

@media (prefers-reduced-motion: reduce) {
  :root { --duracao-rapida: 0ms; --duracao-padrao: 0ms; --duracao-lenta: 0ms; }
}
```

Os valores acima são o ponto de partida e serão ajustados visualmente.

## 5. Padrões de interação
- **Transição entre telas**: fade (`--duracao-padrao`), sem deslocamentos bruscos.
- **Modal**: fundo com desfoque leve + fade e escala de 0,98 → 1.
- **Carregamento**: skeleton com pulso suave, nunca spinner em tela cheia. Aula "gerando" mostra o skeleton dos blocos.
- **Imagens**: entram com fade quando ficam prontas.
- **Botões**: um único botão primário (verde) por tela; o resto é secundário ou texto.
- **Acessibilidade**: contraste AA nos dois temas, foco visível, respeito a `prefers-reduced-motion`.

## 5.1 Geração em segundo plano
- O roteiro leva de alguns segundos a poucos minutos, conforme o modelo. Depois de **Gerar**, o usuário vai para a **Biblioteca** com o aviso "Estamos preparando seu curso"; o cartão aparece "Em preparo" com a capa respirando.
- `AcompanhamentoGeracaoService` (core/geracao) consulta os cursos do usuário a cada 6 s enquanto houver algum em preparo, inclusive depois de recarregar a página. Quando fica pronto, mostra um aviso com o botão **Abrir curso** (em qualquer tela; não avisa quem já está na página do curso) e sinaliza para as listas se atualizarem sem piscar.
- Avisos (`NotificacaoService`) têm tipo (sucesso, info, erro), ação opcional e saída suave.

## 6. Modo leitura
- Tela cheia, fundo liso, coluna de texto com no máximo ~68 caracteres por linha, `--fonte-leitura` em `--texto-leitura`.
- Controles mínimos, em símbolos (`shared/ui/icone.ts`): sair (Esc), tela cheia (F), ouvir/pausar (espaço), professor e, só enquanto ouve, a velocidade. A aula usa os mesmos símbolos: modo leitura, caderno, ouvir e professor.
- Usa os **mesmos componentes de bloco** da aula, em variante "leitura".
