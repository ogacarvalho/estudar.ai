# Geração de Cursos — o núcleo do produto

Atualizado em: 2026-11-07

## 1. Visão geral

```
Pedido do usuário
  │
  ▼
[1] TRIAGEM ─────────── modelo barato · 1 chamada
  │   moderação · gênero · título canônico · palavras-chave
  │   Postgres busca candidatos parecidos → o modelo julga "é o mesmo curso?"
  │   └─ parecido? → devolve sugestões e PARA
  ▼
[2] ROTEIRO ─────────── modelo forte · 1 chamada · saída estruturada (JSON)
  │   curso → módulos → aulas, com plano detalhado de cada aula
  │
  ▼   (sob demanda: quando o dono abre a aula, + pré-carga da próxima)
[3] AULA ────────────── modelo barato · 1 chamada por aula · saída estruturada
  │   template do gênero + roteiro inteiro (prefixo em cache) + plano da aula
  │   → lista de blocos validada
  │
  ├─▶ [4a] IMAGENS ─── API de imagem · só blocos `imagem` marcados no roteiro
  ├─▶ [4b] ÁUDIO ───── Kokoro local · sob demanda na primeira escuta
  │
  ▼   (curso 100% gerado)
[5] DERIVADOS ──────── fila: PDF · audiolivro · certificado
```

**Ideia central:** quanto mais detalhado o roteiro, menos inteligência é necessária para escrever as aulas. O dinheiro vai para o roteiro (1 chamada forte); as 15–30 aulas usam um modelo barato.

## 2. Modelos e orçamento

### 2.1 Modelos (Claude)

| Etapa | Configuração atual | Motivo |
|---|---|---|
| Triagem | `claude-haiku-5-5`, esforço `low` | Classificação simples, volume alto |
| Roteiro | `claude-haiku-5-5`, esforço `medium` | Com os prompts da rodada 3 (formato, ficha, personagem), fica bom a ~US$ 0,004; Opus custava ~US$ 0,45 |
| Aula | `claude-haiku-5-5`, esforço `low` | Sobre um roteiro do Opus, fica perto do Sonnet a 1/20 do custo |

**Decisão (08/11/2026, rodada 3):** custo por curso precisava cair drasticamente; com prompts novos, o roteiro em Haiku `medium` entrega cursos agradáveis e coerentes por US$ 0,03–0,06 o curso inteiro. Opus fica reservado a experimentos ou gêneros que provarem precisar. O roteiro leva 2,5–3 min e roda em segundo plano: o usuário é levado à biblioteca e avisado quando o curso fica pronto.

Referência medida com o roteiro em Opus (esforço `high`), num curso de 24 aulas: roteiro US$ 0,38 e ~3 min (18,4 mil tokens de saída); aula em Haiku US$ 0,004 e 12–17 s; triagem < US$ 0,001.

- Os modelos ficam em **configuração**, não no código. Antes do lançamento, rodar a avaliação da seção 9 para confirmar se o Haiku segura a qualidade das aulas ou se vale o Sonnet (`claude-sonnet-5-5`) com cursos menores.
- Saídas estruturadas (`output_config.format` com JSON Schema) em todas as etapas: nada de "retorne apenas JSON" no prompt nem de normalização manual.
- Preços de referência por milhão de tokens (out/2026; **confirmar antes de fechar**): Haiku 5.5 US$ 0,10 / 0,50 · Sonnet 5.5 US$ 2 / 10 · Opus 5.5 US$ 4 / 20.

### 2.2 Orçamento por curso (teto US$ 1,00)

| Item | Teto | Estimativa |
|---|---|---|
| Triagem | US$ 0,01 | < US$ 0,005 |
| Roteiro | US$ 0,35 | US$ 0,15 – 0,30 |
| Aulas (texto) | US$ 0,25 | ~US$ 0,05 com Haiku |
| Imagens | US$ 0,35 | capa + até 12 imagens (até 2 por aula, ~US$ 0,01 cada) |
| Reserva (re-tentativas) | US$ 0,04 | |

- Toda chamada registra tokens e custo real em `uso_ia` (a API devolve `usage`).
- Antes de cada chamada, o sistema verifica o saldo do curso. Se a próxima etapa não couber, ela não é executada e o curso é marcado para revisão do admin.
- Re-gerações do admin **não** contam no orçamento do assinante.

### 2.3 Cache de prompt
- O prefixo das chamadas de aula é estável: `system` (instruções gerais + template do gênero) + roteiro completo do curso. Ele é marcado com `cache_control`; o plano da aula específica vem depois.
- Leitura de cache custa ~10% da entrada normal. Ganho maior em "completar curso", em que as aulas são geradas em sequência.

## 3. Etapa 1 — Triagem

**Entrada:** texto livre do usuário.

**Saída (JSON):**
```json
{
  "permitido": true,
  "motivo_bloqueio": null,
  "genero": "culinaria",
  "titulo_canonico": "Panificação artesanal com fermentação natural",
  "palavras_chave": ["pão", "fermentação natural", "levain", "panificação", "massa"],
  "idioma": "pt-BR"
}
```

**Similaridade (dois estágios):**
1. **Postgres** busca os ~10 candidatos mais parecidos entre cursos públicos + cursos do próprio usuário:
   - busca textual em português (`tsvector`) no título e na descrição;
   - similaridade de trigramas (`pg_trgm`) no título canônico;
   - sobreposição de palavras-chave (Jaccard).
   - `score = 0,4·trigrama + 0,4·jaccard + 0,2·texto`
2. Se houver candidatos com `score ≥ 0,35`, uma **segunda chamada barata** recebe o pedido + candidatos e responde quais são "o mesmo curso" na prática. Se houver algum, o pedido é interrompido e as sugestões vão para o modal.

Os limiares são configuráveis e devem ser ajustados com dados reais.

## 4. Etapa 2 — Roteiro

**Entrada:** pedido do usuário + resultado da triagem + **template do gênero** (seção "Orientações para o roteiro").

**Saída (JSON):**
```json
{
  "titulo": "string",
  "descricao": "string (2–3 frases para a biblioteca)",
  "publico_alvo": "string",
  "pre_requisitos": ["string"],
  "objetivos": ["string (o que o aluno saberá fazer ao final)"],
  "capa": { "prompt_imagem": "string", "alt": "string" },
  "modulos": [
    {
      "titulo": "string",
      "objetivo": "string",
      "aulas": [
        {
          "titulo": "string",
          "objetivo": "string",
          "conceitos_chave": ["string"],
          "blocos_planejados": ["texto", "passo_a_passo", "exercicio"],
          "exemplos_sugeridos": ["string"],
          "midia": {
            "tipo": "nenhuma | diagrama | imagem",
            "descricao": "string (o que a mídia deve mostrar e por quê)"
          },
          "notas_para_redator": "string (tom, armadilhas, o que NÃO repetir das aulas anteriores)",
          "minutos_estimados": 10
        }
      ]
    }
  ]
}
```

Regras fixas do roteiro (no `system`, valem para todos os gêneros):
- 3 a 20 aulas no total, em 1 a 6 módulos (1 a 6 aulas por módulo), proporcional ao tema: um tema pontual pede 3 a 6 aulas; um amplo, mais.
- Progressão do simples ao complexo; nenhuma aula repete outra.
- No máximo **6 aulas** com `midia.tipo = "imagem"`; usar `diagrama` para processos, fluxos, hierarquias e comparações.
- `notas_para_redator` deve deixar a aula escrevível por um modelo simples, sem precisar "pensar" na estrutura do curso.
- `minutos_estimados` alimenta a carga horária do certificado.

## 5. Etapa 3 — Aula

**Entrada (nesta ordem, para maximizar cache):**
1. `system`: regras gerais de redação + catálogo de blocos + **template do gênero** (seção "Orientações para o redator"). → *cache*
2. Roteiro completo do curso. → *cache*
3. Plano da aula atual + títulos das aulas anteriores e seguinte.

**Saída:** três partes fixas, garantidas pelo schema: `abertura` (realiza a abertura planejada pelo roteiro) → `blocos` (o corpo, catálogo da seção 6) → `resumo` (até 3 pontos + `gancho` para a próxima aula). O sistema salva na ordem abertura → corpo → resumo.

**Princípio (08/11/2026):** problemas de qualidade se resolvem na arquitetura (quem decide o quê, com que visão, em que estrutura), não com regras fixas no código nem listas de proibições. Ex.: as aberturas variam porque o roteiro, que vê o curso inteiro, as planeja; o resumo fica no fim porque é uma parte da estrutura; pronúncia tem bloco próprio; o aviso geral é um campo do roteiro, mostrado uma vez pela plataforma.

Regras gerais de redação:
- Português do Brasil, tom claro e acolhedor, frases curtas.
- Texto entre 800 e 1.500 palavras por aula (o gênero pode ajustar).
- Começar pelo "porquê" e terminar com `resumo`.
- Só usar blocos permitidos pelo gênero.
- Se o plano pede `diagrama`, gerar o bloco `diagrama` em Mermaid. Se pede `imagem`, gerar o bloco `imagem` com prompt detalhado (a imagem é gerada depois).

## 6. Catálogo de blocos

O mesmo catálogo serve para todos os gêneros. O frontend tem **um componente por tipo de bloco**, usado tanto na tela normal quanto no modo leitura.

| Tipo | Campos | Narração (áudio) |
|---|---|---|
| `texto` | `markdown` | lido integralmente |
| `passo_a_passo` | `titulo?`, `passos[{titulo, descricao, dica?}]` | "Passo 1: …" |
| `lista_materiais` | `titulo` (ex.: "Ingredientes"), `itens[{nome, quantidade?, observacao?}]` | lido como lista |
| `codigo` | `linguagem`, `codigo`, `explicacao` | só a `explicacao` + "o código está na tela" |
| `formula` | `latex`, `leitura` (fórmula por extenso), `explicacao` | `leitura` + `explicacao` |
| `exemplo_resolvido` | `enunciado`, `passos[]`, `resposta` | lido integralmente |
| `exercicio` | `enunciado`, `modalidade` (`aberto`/`multipla_escolha`/`pratico`), `alternativas?`, `resposta`, `explicacao` | só o enunciado |
| `tabela` | `titulo?`, `colunas[]`, `linhas[][]` | "Tabela na tela: <titulo>" |
| `atalhos` | `itens[{acao, windows?, mac?}]` | "Atalhos na tela" |
| `vocabulario` | `itens[{termo, traducao, exemplo?}]` | termo + tradução |
| `dialogo` | `falas[{personagem, texto, traducao?}]` | falas |
| `dica` | `texto` | "Dica: …" |
| `alerta` | `nivel` (`atencao`/`seguranca`), `texto` | "Atenção: …" |
| `diagrama` | `mermaid`, `legenda` | `legenda` |
| `imagem` | `prompt`, `estilo` (`foto`/`ilustracao`/`captura_tela`), `alt`, `legenda`, `arquivo_id?` | `legenda` |
| `resumo` | `pontos[]`, `gancho?` (parte fixa da resposta, não bloco do corpo) | lido integralmente |
| `checklist` | `itens[]` | lido como lista |
| `pronuncia` | `itens[{palavra, silabas (tônica em MAIÚSCULAS), observacao?}]` | "Pronúncia na tela" |
| `calculadora` | `titulo`, `variaveis[{nome, rotulo, unidade (reais/porcentagem/numero), valor, sufixo?}]`, `resultados[{rotulo, formula, unidade, sufixo?}]`, `explicacao` | "Calculadora na tela: …" + `explicacao` |
| `modelo` | `titulo`, `descricao`, `formato` (`planilha`/`texto`), `colunas?`, `linhas?`, `texto?` | "Modelo para baixar: …" + `descricao` |

- **Locutor** (PRODUTO.md §6.6, desde 08/11/2026): na primeira vez que alguém pede o áudio de uma aula, um papel
  próprio (Haiku, esforço baixo, ~US$ 0,0015 por aula) reescreve a aula para ser ouvida: números, siglas e símbolos
  por extenso, código e tabelas descritos, listas em frases. Devolve trechos com o índice do bloco de origem (para o
  destaque acompanhar o áudio) e, em cursos de idiomas, marca as falas no idioma estudado. O custo entra no curso,
  sem ser barrado pelo orçamento. Se o locutor falhar, vale a narração derivada dos blocos (coluna "Narração").
- **Interativos** (PRODUTO.md §6.4): na `calculadora` a IA define as variáveis e as fórmulas (só nomes de variáveis,
  números, `+ - * / ^`, parênteses e `min`, `max`, `round`, `abs`, `sqrt`) e o navegador calcula, sem `eval`. O `modelo`
  vira um arquivo para baixar (planilha CSV que abre no Excel, ou texto).
- O roteiro recebe cada bloco permitido com uma descrição de uma linha (`CatalogoBlocos.Descricoes`), para saber o
  que cada um oferece ao aluno.
- **Visuais são partes fixas** (08/11/2026): o roteiro planeja os visuais de cada aula (`visuais`: imagens e
  diagramas, na ordem). No schema da aula, cada um vira uma propriedade obrigatória (`visual_1`, `visual_2`...) já
  com o tipo certo e um `apos_bloco` (depois de qual bloco do corpo ele entra; -1 = logo após a abertura). `imagem` e
  `diagrama` não são mais blocos livres do corpo. Motivo: com eles livres, o redator barato omitia a maioria das
  imagens (2 de 8 num curso de teste); com campos próprios, 8 de 8.
- **Identidade visual e imagem de abertura** (08/11/2026): o roteiro define `identidade_visual` (estilo das
  ilustrações em inglês + aparência fixa de cada personagem) e, em cada aula, `imagem_abertura` (a cena larga que abre
  a aula, como a capa de um capítulo). O gerador de imagem usa o estilo do curso no lugar do estilo do gênero, e o
  redator copia a aparência do personagem quando ele aparece numa cena. A imagem de abertura é parte fixa da aula
  (`imagem_abertura`) e vira o primeiro bloco (`imagem` com `papel: "abertura"`). Todas as imagens de aula são
  geradas em paisagem. Teto dos visuais do meio da aula: 8 imagens por curso (aberturas à parte).
- `diagrama` usa **Mermaid**, renderizado em SVG no navegador. É mais confiável que pedir SVG cru a um modelo barato e custa zero.
- O JSON de blocos é validado por schema; se falhar, uma nova tentativa é feita (conta no orçamento).

## 7. Imagens

- **Capa**: sempre, a partir de `capa.prompt_imagem` do roteiro.
- **Aulas**: só onde o roteiro marcou `midia.tipo = "imagem"` (máximo 6).
- Gerada **em fila**, de forma assíncrona: a aula aparece imediatamente e a imagem entra com fade quando ficar pronta. Falha de imagem nunca bloqueia a aula.
- Prompt final = prompt do bloco + **sufixo de estilo do gênero** (ver `generos/`), para manter identidade visual.
- **Provedor**: interface `IGeradorImagem` com implementação trocável por configuração.
  - Inicial: **OpenAI GPT Image**, qualidade baixa/média, 1024×1024 (capa 1536×1024).
  - Alternativa mais barata a avaliar: **Flux** via provedor hospedado.
  - Preços em out/2026 giram entre ~US$ 0,01 e 0,06 por imagem conforme modelo e qualidade, mas as fontes divergem. **Confirmar na página oficial de cada provedor** e escolher pelo teste de qualidade da seção 9.
- Formato de armazenamento: WebP.

## 8. Áudio

- **Kokoro** (serviço local, já existente em `../TTS`), voz em português do Brasil.
- Áudio da aula gerado **na primeira vez que alguém aperta play** e guardado. Próximas escutas reaproveitam o arquivo.
- Formato **Opus** (`.ogg`/`.webm`) em taxa baixa, ~5× menor que MP3.
- **Audiolivro**: concatenação (ffmpeg) dos áudios das aulas, após 100%. Aulas sem áudio são geradas antes.

## 9. Avaliação antes do lançamento

1. Escolher 3 temas em gêneros diferentes (ex.: programação, culinária, negócios).
2. Gerar o roteiro uma vez (Opus).
3. Gerar as mesmas 5 aulas com Haiku e com Sonnet.
4. Comparar: precisão, clareza, aderência ao plano, uso correto dos blocos e custo real.
5. Repetir com 2 provedores de imagem para 6 prompts.
6. Fixar modelos e provedor na configuração.

## 10. Jobs da fila

| Tipo | Alvo | Gatilho |
|---|---|---|
| `gerar_roteiro` | curso | criação / re-gerar roteiro |
| `gerar_aula` | aula | abrir aula / pré-carga / completar curso / re-gerar conteúdo |
| `gerar_imagem` | arquivo | aula gerada com bloco `imagem`; capa |
| `gerar_audio_aula` | aula | primeiro play / audiolivro |
| `completar_curso` | curso | publicar / ação do admin (enfileira as aulas faltantes) |
| `gerar_pdf` | curso | pedido, com curso 100% |
| `gerar_audiolivro` | curso | pedido, com curso 100% |
| `gerar_certificado` | inscrição | conclusão do curso |

A triagem **não** é job: é síncrona na requisição de criação (resposta em ~1–2 s), porque o usuário precisa saber na hora se existe curso parecido.
