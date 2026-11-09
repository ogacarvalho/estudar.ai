# Geração de Cursos — o núcleo do produto

Atualizado em: 2026-11-08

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
[2] ROTEIRO ─────────── Haiku medium · 1 chamada · saída estruturada (JSON)
  │   ficha → módulos → missão final → objetivos/título; plano detalhado de cada aula
  │   (formato, abertura, prática, visuais, imagem de abertura) + identidade visual
  │
  ▼   (sob demanda: quando o dono abre a aula, + pré-carga da próxima)
[3] AULA ────────────── Haiku low · redator + revisor (Haiku medium) · saída estruturada
  │   template do gênero + roteiro inteiro (prefixo em cache) + plano da aula
  │   → partes fixas: abertura · blocos · visuais · prática · resumo
  │
  ├─▶ [4a] IMAGENS ─── API de imagem · capa, abertura de cada aula e visuais planejados
  ├─▶ [4b] ÁUDIO ───── locutor (Haiku) reescreve para ouvir → Kokoro · na primeira escuta
  │
  ▼   (curso 100% gerado)
[5] DERIVADOS ──────── fila: PDF · audiolivro · certificado
```

**Ideia central:** quanto mais detalhado o roteiro, menos inteligência é necessária para escrever as aulas. O roteiro (1 chamada) decide tudo o que exige visão do curso; as 3 a 20 aulas são escritas por um modelo barato e conferidas por um revisor.

## 2. Modelos e orçamento

### 2.1 Modelos (Claude)

| Etapa | Configuração atual | Motivo |
|---|---|---|
| Triagem | `claude-haiku-5-5`, esforço `low` | Classificação simples, volume alto |
| Roteiro | `claude-haiku-5-5`, esforço `medium` | Com os prompts da rodada 3 (formato, ficha, personagem), fica bom a ~US$ 0,004; Opus custava ~US$ 0,45 |
| Aula | `claude-haiku-5-5`, esforço `low` | Com o plano detalhado do roteiro, fica perto do Sonnet a 1/20 do custo |
| Revisão | `claude-haiku-5-5`, esforço `medium` | Confere fatos, contas, respostas da prática e a ficha antes de salvar (~2 correções reais por aula, rodada 5) |
| Professor | `claude-haiku-5-5`, esforço `low` | Dúvidas do aluno; fora do orçamento do curso (PRODUTO.md §6.2) |
| Locutor | `claude-haiku-5-5`, esforço `low` | Reescreve a aula para o áudio (§6) |

**Decisão (08/11/2026, rodada 3):** custo por curso precisava cair drasticamente; com prompts novos, o roteiro em Haiku `medium` entrega cursos agradáveis e coerentes por US$ 0,03–0,06 o curso inteiro. Opus fica reservado a experimentos ou gêneros que provarem precisar. O roteiro roda em segundo plano (Haiku: ~1 min; Opus: 2,5–3 min): o usuário é levado à biblioteca e avisado quando o curso fica pronto.

Referência medida com o roteiro em Opus (esforço `high`), num curso de 24 aulas: roteiro US$ 0,38 e ~3 min (18,4 mil tokens de saída); aula em Haiku US$ 0,004 e 12–17 s; triagem < US$ 0,001.

- Os modelos ficam em **configuração**, não no código. Antes do lançamento, rodar a avaliação da seção 9 para confirmar se o Haiku segura a qualidade das aulas ou se vale o Sonnet (`claude-sonnet-5-5`) com cursos menores.
- Saídas estruturadas (`output_config.format` com JSON Schema) em todas as etapas: nada de "retorne apenas JSON" no prompt nem de normalização manual.
- Preços de referência por milhão de tokens (out/2026; **confirmar antes de fechar**): Haiku 5.5 US$ 0,10 / 0,50 · Sonnet 5.5 US$ 2 / 10 · Opus 5.5 US$ 4 / 20.

### 2.2 Orçamento por curso (teto US$ 1,00)

| Item | Teto | Estimativa |
|---|---|---|
| Triagem | US$ 0,01 | < US$ 0,005 |
| Roteiro | US$ 0,35 | ~US$ 0,005 com Haiku (US$ 0,30–0,45 com Opus) |
| Aulas (texto + revisão) | US$ 0,25 | ~US$ 0,007 por aula com Haiku |
| Imagens | US$ 0,35 | capa + abertura de cada aula + até 8 visuais (até 2 por aula), ~US$ 0,01 cada |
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

**Saída (JSON)** — referência: `Geracao/Roteiro/ModeloRoteiro.cs`. A ordem das propriedades no schema é a ordem em
que o modelo pensa: primeiro os fatos, depois a estrutura, por último o título (que assim não promete o que o curso
não tem).
```json
{
  "ficha_do_curso": ["fatos que todas as aulas respeitam: personagens, números de referência, versões, termos"],
  "identidade_visual": { "estilo": "estilo das ilustrações (inglês)", "personagens": [{ "nome": "", "aparencia": "" }] },
  "idioma_alvo": "en-US | null (só em idiomas)",
  "aviso": "aviso único do curso, mostrado pela plataforma | null",
  "modulos": [
    {
      "titulo": "string",
      "objetivo": "string",
      "aulas": [
        {
          "titulo": "string (resultado ou curiosidade, não o nome do conceito)",
          "objetivo": "verbo de ação",
          "formato": "cena | passo_a_passo | desafio | mito_verdade | comparacao | caso_real | explicacao",
          "abertura": "como a aula começa (planejada aqui para as aberturas variarem)",
          "conceitos_chave": ["até 4"],
          "blocos_planejados": ["passo_a_passo", "codigo"],
          "exemplos_sugeridos": ["até 2"],
          "visuais": [{ "tipo": "imagem | diagrama", "descricao": "o que mostrar e por quê" }],
          "imagem_abertura": "a cena larga que abre a aula",
          "pratica": "o que o aluno faz e o que retoma de aulas anteriores",
          "notas_para_redator": "até 50 palavras: ideia central, momento aha, armadilha",
          "minutos_estimados": 10
        }
      ]
    }
  ],
  "missao_final": { "...": "mesma forma de uma aula; vira sempre a última aula do curso" },
  "objetivos": ["o que o aluno saberá fazer"],
  "publico_alvo": "string",
  "pre_requisitos": ["string"],
  "titulo": "string (promessa)",
  "descricao": "2–3 frases para a biblioteca",
  "capa": { "prompt_imagem": "string", "alt": "string" }
}
```

Regras fixas do roteiro (no `system`, valem para todos os gêneros; os limites também são garantidos por `LimitesRoteiro`):
- 3 a 20 aulas no total (a missão final conta), em 1 a 6 módulos (1 a 6 aulas por módulo), proporcional ao tema.
- Progressão do simples ao complexo; nenhuma aula repete outra.
- Até 3 visuais por aula, no máximo 2 imagens por aula e 8 no curso (fora capa e aberturas); imagens além do teto
  viram diagrama. Diagramas para processos, fluxos, proporções e comparações.
- `notas_para_redator` deixa a aula escrevível por um modelo simples, sem precisar "pensar" na estrutura do curso.
- `minutos_estimados` alimenta a carga horária do certificado.

## 5. Etapa 3 — Aula

**Entrada (nesta ordem, para maximizar cache):**
1. `system`: regras gerais de redação + catálogo de blocos + **template do gênero** (seção "Orientações para o redator"). → *cache*
2. Roteiro completo do curso. → *cache*
3. Plano da aula atual + títulos das aulas anteriores e seguinte.

**Saída:** partes fixas, garantidas pelo schema: `imagem_abertura` → `abertura` (realiza a abertura planejada pelo
roteiro) → `blocos` (o corpo, catálogo da seção 6) com `visual_1..N` encaixados por `apos_bloco` → `pratica` (1 a 3
questões planejadas, com retomada de aulas anteriores) → `resumo` (até 3 pontos + `gancho`). O **revisor** recebe a
aula pronta e devolve a versão final no mesmo schema; se falhar, vale a do redator.

**Princípio (08/11/2026):** problemas de qualidade se resolvem na arquitetura (quem decide o quê, com que visão, em que estrutura), não com regras fixas no código nem listas de proibições. Ex.: as aberturas variam porque o roteiro, que vê o curso inteiro, as planeja; o resumo fica no fim porque é uma parte da estrutura; pronúncia tem bloco próprio; o aviso geral é um campo do roteiro, mostrado uma vez pela plataforma.

Regras gerais de redação (texto completo em `PromptAula.RegrasGerais`):
- Português do Brasil, tom de conversa, frases curtas; escrito para ser lido **e** ouvido.
- Entre 400 e 800 palavras por aula, uma ideia central; seguir o `formato` do plano.
- Sem anunciar o que a aula vai ensinar nem recapitular; listas com até 8 itens; no máximo 1 dica e 1 alerta.
- Respeitar a `ficha_do_curso`; precisão acima de tudo (atalhos e comandos só com certeza).
- Só usar blocos permitidos pelo gênero.

## 6. Catálogo de blocos

O mesmo catálogo serve para todos os gêneros. O frontend tem **um componente por tipo de bloco**, usado tanto na tela normal quanto no modo leitura.

| Tipo | Campos | Narração (áudio) |
|---|---|---|
| `texto` | `markdown` | lido integralmente |
| `passo_a_passo` | `titulo?`, `passos[{titulo, descricao, dica?}]` | "Passo 1: …" |
| `lista_materiais` | `titulo` (ex.: "Ingredientes"), `itens[{nome, quantidade?, observacao?}]` | lido como lista |
| `codigo` | `linguagem`, `arquivo?`, `codigo`, `saida?` (o que aparece ao rodar), `explicacao` | só a `explicacao` + "o código está na tela" |
| `formula` | `latex`, `leitura` (fórmula por extenso), `explicacao` | `leitura` + `explicacao` |
| `exemplo_resolvido` | `enunciado`, `passos[]`, `resposta` | lido integralmente |
| `exercicio` | `enunciado`, `modalidade` (`aberto`/`multipla_escolha`/`pratico`), `alternativas?`, `resposta`, `explicacao` | só o enunciado |
| `tabela` | `titulo?`, `colunas[]`, `linhas[][]` | "Tabela na tela: <titulo>" |
| `atalhos` | `itens[{acao, windows?, mac?}]` | "Atalhos na tela" |
| `vocabulario` | `itens[{termo, leitura?, traducao, exemplo?}]` | leitura do termo + tradução |
| `dialogo` | `falas[{personagem, texto, leitura?, traducao?}]` | leitura da fala + tradução |
| `dica` | `texto` | "Dica: …" |
| `alerta` | `nivel` (`atencao`/`seguranca`), `texto` | "Atenção: …" |
| `diagrama` | `mermaid`, `legenda` | `legenda` |
| `imagem` | `prompt`, `estilo` (`foto`/`ilustracao`/`captura_tela`), `alt`, `legenda`, `arquivo_id?` | `legenda` |
| `resumo` | `pontos[]`, `gancho?` (parte fixa da resposta, não bloco do corpo) | lido integralmente |
| `checklist` | `itens[]` | lido como lista |
| `pronuncia` | `itens[{palavra, leitura?, silabas (tônica em MAIÚSCULAS), observacao?}]` | leituras |
| `calculadora` | `titulo`, `variaveis[{nome, rotulo, unidade (reais/porcentagem/numero), valor, sufixo?}]`, `resultados[{rotulo, formula, unidade, sufixo?}]`, `explicacao` | "Calculadora na tela: …" + `explicacao` |
| `modelo` | `titulo`, `descricao`, `formato` (`planilha`/`texto`), `colunas?`, `linhas?`, `texto?` | "Modelo para baixar: …" + `descricao` |

- **Locutor** (PRODUTO.md §6.6, desde 08/11/2026): na primeira vez que alguém pede o áudio de uma aula, um papel
  próprio (Haiku, esforço baixo, ~US$ 0,0015 por aula) reescreve a aula para ser ouvida: números, siglas e símbolos
  por extenso, código e tabelas descritos, listas em frases. Devolve trechos com o índice do bloco de origem (para o
  destaque acompanhar o áudio). O custo entra no curso,
  sem ser barrado pelo orçamento. Se o locutor falhar, vale a narração derivada dos blocos (coluna "Narração").
- **Uma voz só, qualquer idioma** (08/11/2026): o Kokoro só tem vozes para alguns idiomas e a troca de voz quebrava a
  narração. Agora toda palavra estrangeira chega **reescrita para a voz em português** ("Hello" → "Rélou"): nos itens de
  `vocabulario`, `dialogo` e `pronuncia`, o redator escreve a `leitura` (nunca aparece na tela; o revisor confere a
  tônica e as letras); no resto da aula, o locutor reescreve os termos estrangeiros. O botão **ouvir** de cada item
  (`GET /api/aulas/{id}/ouvir/{bloco}/{item}`) sintetiza só a `leitura` gravada na aula e guarda o áudio pelo conteúdo
  (`leituras/` no armazenamento): custo zero depois da primeira vez. Limite: é uma aproximação com sotaque brasileiro.
- **Voz do curso** (08/11/2026): o dono escolhe a voz da narração no Gerenciar (`PUT /api/cursos/{id}/voz`), ouvindo
  uma amostra de cada (`GET /api/vozes/{id}/amostra`, a mesma frase para todas, guardada em `leituras/`). A lista é
  configuração (`Tts:Vozes`) e só tem as vozes nativas de português do Kokoro (Dora, Alex, Santa): as outras falam
  português com fonemas de outro idioma, e a `leitura` reescrita pressupõe uma voz brasileira. A escolha vale para
  aulas, audiolivro e botão ouvir, e só pode mudar até o primeiro áudio de aula ou a primeira aula concluída
  (ação `escolher_voz`): o curso inteiro fala com a mesma voz.
- **Resultado do código**: `saida` mostra o que o código imprime ao rodar, em qualquer linguagem, sem executar nada
  (o revisor confere). Fórmulas de planilha usam `codigo` com linguagem `excel`.
- **Arquivo de prática** (gêneros com `arquivo_pratica: true`: ferramentas de software, finanças, negócios): depois do
  roteiro, um papel próprio, o **designer da base** (`PromptArquivoPratica`, Haiku `low`, ~US$ 0,001), lê o roteiro e
  descreve abas e colunas (tipos: lista, inteiro, decimal, moeda, data, sequencia, referencia, calculada; cada coluna
  com `parametros` conforme o tipo e `soma`, se o total da coluna tem sentido), ou devolve vazio se o curso não pratica num arquivo. Papel próprio porque o
  schema do roteiro está no limite das saídas estruturadas ("compiled grammar is too large" com qualquer campo a
  mais). `GeradorArquivoPratica` gera os dados de forma determinística (listas com um valor por linha viram cadastro
  alinhado, ex.: Produto × Categoria; referências à mesma aba numa linha vêm do mesmo registro, ex.: Código e Preço do
  mesmo produto), calcula os **fatos** (linhas por categoria, somas e somas por categoria só nas colunas com `soma`;
  nas demais, como preço unitário, média, mínimo e máximo; primeiras linhas) e grava o `.xlsx` (ClosedXML) uma vez. Os fatos ficam no roteiro salvo
  (`arquivo_pratica.fatos`): as aulas e o revisor usam os números reais da base. Colunas `calculada` não vão para o
  arquivo (o aluno as cria nas aulas). Download: página do curso e ícone de planilha na aula.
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
- **Abertura de cada aula**: sempre (parte fixa `imagem_abertura`, paisagem).
- **Visuais do meio da aula**: os `visuais` do tipo imagem planejados no roteiro (até 2 por aula, 8 por curso).
- Gerada **em fila**, de forma assíncrona: a aula aparece imediatamente e a imagem entra com fade quando ficar pronta. Falha de imagem nunca bloqueia a aula.
- Prompt final = prompt do bloco + **estilo do curso** (`identidade_visual.estilo`); cursos antigos usam o sufixo de estilo do gênero.
- **Provedor**: interface `IGeradorImagem` com implementação trocável por configuração.
  - Atual: **OpenAI `gpt-image-1-mini`**, qualidade `low`; imagens de aula em paisagem.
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
