# Qualidade dos cursos — rubrica e experimentos

Atualizado em: 2026-11-08

## 1. A meta

Um curso é **bom o suficiente** quando alguém que o termina recomendaria a plataforma: aprendeu algo útil e
correto, conseguiu aplicar e não sentiu que leu "texto de IA". O diagnóstico automático do Inspecionar cobre a
**forma** (regras dos prompts); esta rubrica cobre o **conteúdo**.

## 2. Rubrica (nota de 1 a 5 por critério)

| Critério | 1 — ruim | 3 — aceitável | 5 — recomendável |
|---|---|---|---|
| **Precisão** | Erros factuais ou conselhos perigosos | Correto, mas genérico ou com imprecisões menores | Correto e específico; números, termos e passos conferem |
| **Profundidade** | Só "faça isso" | Explica o quê e o como | Explica o porquê, como saber se deu certo e o erro comum |
| **Prática** | Nada para fazer | Exemplos soltos | Exercício ou tarefa realista que o aluno consegue executar |
| **Progressão** | Aulas repetidas ou fora de ordem | Ordem razoável, alguma repetição | Cada aula se apoia na anterior, sem repetir |
| **Coerência** | Aulas se contradizem | Pequenas inconsistências | Mesmos números, termos e decisões no curso inteiro |
| **Adequação** | Ignora o público e o contexto (Brasil, iniciante) | Parcialmente adaptado | Feito para o público do pedido (moeda, leis, ferramentas e exemplos brasileiros) |
| **Texto** | Enrolado, repetitivo, "cara de IA" | Claro, mas burocrático | Claro, próximo e agradável de ler (e de ouvir na narração) |

**Barra para lançar um gênero:** média ≥ 4 e nenhum critério abaixo de 3 nos cursos de teste.

## 3. Como os experimentos rodam

- A definição fica em `backend/experimentos/*.json`: temas × variantes de modelo/esforço.
- `dotnet run --project src/CourseAi --launch-profile http -- experimento criar <caminho absoluto do json>` cria um curso
  privado da plataforma por variante, inscreve o admin dono (o curso aparece em "Meus cursos" e na aba lateral)
  e enfileira o roteiro e as N primeiras aulas.
  A API em execução processa a fila.
- `... -- experimento clonar <cursoId> <rotulo> <modeloAula> <esforcoAula> [aulas]` copia o roteiro de um curso para outro,
  mudando só o modelo das aulas (isola o efeito do redator). O clone também inscreve o admin dono.
- Cada curso guarda a variante em `curso.config_ia` e o nome do experimento em `curso.experimento`; o Inspecionar mostra
  pedidos, respostas, custos e diagnóstico de cada um.

> **08/11/2026:** todos os cursos de teste anteriores foram apagados (cópia em `course.ai/.backups/antes-limpeza-2026-11-08/`).
> Os experimentos listados abaixo são histórico; os IDs citados não existem mais.

## 4. Experimentos

### 2026-11-08 — modelos (onda 1)
Temas: "Excel para o trabalho", "Organizar as finanças pessoais", "Marketing no Instagram para pequenos negócios".
Roteiro: Haiku `low` × Sonnet `medium` × Opus `high` (aulas em Haiku `low`). Depois, o roteiro do Opus clonado com
aulas em Sonnet `medium`. 12 cursos, 36 aulas, custo total de texto US$ 2,40.

**Roteiro (1 chamada por curso)**

| Modelo | Tempo | Custo | Aulas | Leitura |
|---|---|---|---|---|
| Haiku `low` | 25–40 s | US$ 0,003–0,005 | 16–18 | Correto e genérico; cauteloso demais (evita até conceitos básicos para "não indicar produto") |
| Sonnet `medium` | 52–61 s | US$ 0,08–0,10 | 20–27 | Sólido e completo, mas exemplos soltos entre as aulas |
| Opus `high` | 147–191 s | US$ 0,32–0,43 | 22–27 | Muito superior: personagens fixos com os mesmos números do início ao fim, contexto brasileiro (13º, IPVA, Pix, FGC, golpes), armadilha de cada aula, fronteiras claras entre aulas |

**Aula (mesmo plano, redator diferente)**

| Redator | Custo/aula | Leitura |
|---|---|---|
| Haiku `low` sobre roteiro do Haiku | US$ 0,002–0,003 | Correto e útil, sem fio condutor entre aulas |
| Haiku `low` sobre roteiro do Opus | US$ 0,004–0,005 | 50–70% mais conteúdo; bom (≈ 4/5); deslizes de coerência e de detalhes técnicos (3 atalhos de Mac errados no Excel) |
| Sonnet `medium` sobre roteiro do Opus | US$ 0,076–0,095 | Um pouco melhor: amarra exemplos, acerta os detalhes técnicos; custa ~20× o Haiku |

**Conclusões**
1. O roteiro é a alavanca: o salto de qualidade do curso vem do Opus, e o roteiro dele melhora também as aulas do Haiku.
2. Aulas em Sonnet não cabem no teto (20 aulas ≈ US$ 1,80); a diferença para o Haiku é pequena por aula.
3. Configuração candidata: roteiro Opus `high` + aulas Haiku `low` ≈ US$ 0,40 + 20 × 0,005 ≈ **US$ 0,50 de texto por curso**.
4. A testar: Opus `medium` no roteiro (tempo e custo), Haiku `medium` nas aulas (precisão de detalhes), e as correções de
   estrutura (fatos do curso, revisão de detalhes técnicos).
5. O tempo do roteiro no Opus (2,5–3 min) exige mudança de UX: estrutura primeiro e detalhamento em paralelo, ou streaming.

### 2026-11-08 — rodada 2 (ficha do curso e esforço)
Mudanças testadas: campo `ficha_do_curso` no roteiro (personagens, valores de referência, versão, termos, decisões),
regras novas no redator (respeitar a ficha, não adivinhar atalhos/comandos, avisos no máximo uma vez, alertas só do
risco da aula) e resumo sempre no fim (garantido no código). Variantes: Opus `medium` × `high` no roteiro; Haiku
`medium` × `low` nas aulas. Custo: US$ 1,29 (3 roteiros + 12 aulas).

| Achado | Resultado |
|---|---|
| Ficha do curso | Excelente nas duas variantes do Opus: versão do Excel e limites de função, arquivo-base com colunas e produtos, regras de comissão, nomes de Tabelas, convenção de atalhos; em finanças, personagem com todos os números e terminologia única |
| Aulas respeitam a ficha | Sim: mesmos números da personagem em todas as aulas, mesmo arquivo e produtos |
| Atalhos de Mac | Haiku `low` passou a deixar "—" quando não sabe, em vez de errar |
| Opus `medium` × `high` | Qualidade equivalente; economia pequena (≈ 10% de tempo e custo). O que pesa é o tamanho do roteiro (28–29 aulas no Excel) |
| Haiku `medium` nas aulas | Não melhorou: errou 2 atalhos (Ctrl+B para negrito no Excel em português; Cmd+; no Mac) e ficou mais lento |
| Resumo no fim | 100% (garantido no código) |
| Avisos "ilustrativos" | Diminuíram, mas o Haiku ainda repete em aulas de finanças |

**Decisão:** roteiro Opus `high` + ficha do curso; aulas Haiku `low`. Próximo: tamanho ideal do curso (o Opus tende ao
máximo de 30 aulas, o que alonga o roteiro para ~3,5 min e encarece) e trabalho por gênero, começando pela onda 1.

### 2026-11-08 — rodada 3 (custo drástico + aulas agradáveis)
Prompts reescritos: promessa no título, títulos de aula com resultado/curiosidade, `formato` por aula (cena, passo a
passo, desafio, mito × verdade, comparação, caso real, explicação), notas de até 50 palavras, aulas de 400–800 palavras,
abertura que fisga (fórmulas proibidas), sem recapitular, listas ≤ 8, ≤ 2 exercícios, resumo de 3 pontos com gancho.
Cursos completos (todas as aulas), aulas em Haiku `low`:

| Tema | Roteiro Sonnet `low` | Roteiro Haiku `medium` |
|---|---|---|
| Pão de queijo | US$ 0,093 · 10 aulas | US$ 0,026 · 6 aulas |
| Inglês para viagens | US$ 0,089 · 10 aulas | US$ 0,062 · 12 aulas |
| Finanças pessoais | US$ 0,097 · 12 aulas | US$ 0,036 · 9 aulas |

Leitura: formatos variados, personagens (Camila, Marina, Dona Cida e Bia), títulos atraentes e aulas curtas nos dois.
O pão de queijo do Haiku (lido inteiro) ficou bom: prático, agradável, tamanho certo. O Sonnet narra um pouco melhor,
mas dimensiona maior e custa 3× mais. Restavam: "Quem nunca…" como fórmula nova de abertura, pseudofonética no inglês,
algumas aulas sem resumo, "Módulo 1: Módulo 1:", título prometendo "5 aulas" com 6, e quase nenhuma imagem (limite de
2). Imagens em qualidade baixa: capa com cara de foto profissional; ilustração de aula coerente — mantida a qualidade baixa.

**Decisão:** roteiro Haiku `medium` + aulas Haiku `low` (≈ US$ 0,03–0,06 de texto por curso), imagens em até metade das
aulas (máx. 6, ~US$ 0,01 cada) + capa; correções aplicadas (fórmulas proibidas, pronúncia, numeração removida no código).

### 2026-11-08 — rodada 4 (qualidade na arquitetura)
Remendos determinísticos removidos (regex de numeração, reordenação do resumo, listas de aberturas proibidas). No lugar:
abertura planejada pelo roteiro, resposta da aula em três partes (abertura → blocos → resumo com gancho), contrato dos
campos no schema, bloco `pronuncia` e `aviso` do curso. Pão de queijo (6 aulas, US$ 0,048) e inglês (9 aulas, US$ 0,045):
aberturas variadas e fiéis ao plano, resumo com gancho em 100% das aulas, aviso só onde cabe, títulos sem numeração
duplicada. A pseudofonética migrou para o campo `silabas`; descrever o campo no schema ("a mesma palavra, com a grafia
original, dividida") resolveu (va-CA-tion, PASS-port). Alertas de segurança ainda frequentes na culinária (5 de 6 aulas).

### 2026-11-08 — rodada 5 (estrutura de aprendizagem)
Prática como parte fixa da aula (1 a 3 questões, planejadas no roteiro, com retomada de aulas anteriores), revisor
(Haiku `medium`) antes de salvar, áudio no idioma ensinado e templates da onda 1 reescritos. Cursos completos:

| Tema | Aulas | Custo (texto + imagens) |
|---|---|---|
| Excel para o trabalho | 10 | US$ 0,120 |
| Organizar as finanças pessoais | 7 | US$ 0,056 |
| Gestão de um pequeno restaurante | 14 | US$ 0,137 |
| Marketing no Instagram | 12 | US$ 0,083 |
| Inglês para viagens | 12 | US$ 0,089 |

Revisor: corrigiu em média ~2 itens por aula, quase sempre reais: contas que não fechavam, alternativas "erradas" que
estavam certas, explicações que contradiziam a aula, sintaxe de PROCV, sílaba tônica ("EL-e-va-tor"), transcrição
fonética fora do formato, e itens do plano esquecidos (imagem, prática). Custa ~US$ 0,0035 por aula (um pouco mais que
o redator). Efeito colateral: regras colocadas na ficha ("toda aula com conversa deve incluir…") viraram repetição;
contrato da ficha passou a dizer que ela guarda fatos, não regras. Áudio: falas e termos em inglês na voz americana,
tradução em português (35 trechos, sem erro).

### 2026-11-08 — rodada 6 (ordem de geração e missão final)
Leitura completa do curso de finanças da rodada 5: contas corretas, prática que pede aplicação com "o erro mais comum"
explicado, formatos variados. Dois defeitos de arquitetura: o título prometia "8 aulas" num curso de 7 (o título era
escrito antes da estrutura) e a missão final prometida nas notas não existia. Soluções estruturais: o schema do roteiro
passou a gerar ficha → módulos → missão final → objetivos, título e descrição; a missão final ganhou campo próprio e é
sempre a última aula (conta no limite de 20). Validação: pão de queijo (6 aulas) e finanças (10 aulas) terminam com
missão e têm títulos fiéis ao conteúdo. Os 20 templates de gênero foram reescritos na arquitetura nova.

### 2026-11-08 — rodada 7 (ondas 2 e 3, templates reescritos)
Cursos completos em 6 gêneros, sem nenhuma falha:

| Tema | Gênero | Aulas | Custo |
|---|---|---|---|
| Python do zero para automatizar tarefas | programação | 12 | US$ 0,110 |
| Falar em público sem travar | desenvolvimento pessoal | 7 | US$ 0,047 |
| Dormir melhor | saúde e bem-estar | 7 | US$ 0,054 |
| Direitos do consumidor na prática | direito | 10 | US$ 0,092 |
| Porcentagem e regra de três | exatas | 7 | US$ 0,085 |
| Violão para iniciantes | música | 7 | US$ 0,059 |

Estrutura: personagem e ficha específicos do gênero (Python 3.12 + biblioteca padrão + projeto `resumo_pedidos.py`;
afinação e numeração dos dedos no violão; caso da batedeira de R$ 480 no direito), formatos variados, missão final em
todos, aviso só onde cabe (direito, saúde com CVV 188, Python com backup; nenhum em exatas e música).
Precisão conferida nos pontos de maior risco: código Python correto (DictReader, newline='', conversões, erro clássico);
CDC correto (arts. 6º, 18, 26 e 49; vício oculto); acordes e afinação corretos. Um deslize: uma resposta de exercício de
direito sugere troca ou devolução imediatas por defeito, quando o CDC prevê primeiro o prazo de 30 dias para conserto
(a aula 2.3 explica certo) — o revisor deixou passar.

### 2026-11-08 — rodada 12 (experiência de estudo, 5 gêneros)
Objetivo diferente das anteriores: **fazer** os cursos como aluno e achar o que falta na experiência (não no texto).
Cursos completos, configuração padrão (roteiro Haiku `medium`, aulas Haiku `low` + revisor), sem nenhuma falha:

| Tema | Gênero | Aulas | Texto | Imagens* |
|---|---|---|---|---|
| JavaScript do zero (lista de tarefas da Bia) | programação | 7 | US$ 0,059 | US$ 0,12 |
| Espanhol para viajar pela América do Sul | idiomas | 11 | US$ 0,089 | US$ 0,20 |
| Excel para o trabalho (relatório da Camila) | ferramentas de software | 11 | US$ 0,100 | US$ 0,07 |
| Vender pelo Instagram e WhatsApp (Ateliê Girassol) | marketing | 9 | US$ 0,068 | US$ 0,15 |
| Treino em casa sem equipamentos | saúde | 7 | US$ 0,050 | (na fila) |

\* parcial: parte das imagens ainda estava na fila na medição. Roteiro ~60 s; aula com revisão ~36 s.

**Conteúdo:** bom nos cinco (personagem e ficha coerentes, prática que retoma aulas anteriores, missão final).
**Defeitos de conteúdo achados** (todos com causa na arquitetura, não no redator):
- Excel: números contraditórios entre aulas (Leste com 46 vendas na 1.1 e 55 na 2.3) e a SOMASE ensinada com os
  argumentos na ordem da SOMASES na 2.3 (a 1.3 acerta). Causa: o arquivo `Vendas_Marco.xlsx` da ficha não existe;
  cada aula inventa os números. O revisor não pegou a SOMASE.
- Espanhol: imagem com texto escrito errado ("pará llars" no lugar de "para llevar"). Causa: o roteiro planejou um
  visual cujo sentido depende de texto escrito; modelos de imagem não escrevem.
- Diálogos às vezes saem em texto corrido em vez do bloco `dialogo`; código às vezes vai dentro do `texto` (e se
  repete no bloco `codigo` logo depois); fórmulas de Excel vão no texto porque o gênero não permite `codigo`.

**Experiência (o que o aluno sente falta):** ver PRODUTO.md §6.8 — proposta de recursos por gênero.

### Rodada 13 (08/11/2026): base de prática coerente e nomes em português (r16 a r21, Excel)
Seis cursos de Excel (PROCX, SOMASE, tabela dinâmica), um por correção, até a base sair coerente:
- **Somas sem sentido** (soma de preços unitários): o designer marca `soma` em cada coluna; colunas por unidade ou
  medidas recebem média, mínimo e máximo (também por categoria).
- **Código e preço de produtos diferentes na mesma venda**: referências à mesma aba numa linha vêm do mesmo registro;
  a calculada pode usar a coluna do cadastro (`[Quantidade] * [Produtos.Preço]`); o designer não repete dado do
  cadastro como lista ou moeda sorteada, e todo valor derivado é calculada.
- **Exemplo de busca com o resultado errado** (citava o preço de outro produto): as primeiras linhas dos fatos
  trazem o registro referenciado; agrupamentos em que cada valor é único (cadastro de vendedores) saem dos fatos;
  números de sequência sem separador e na ordem final das linhas.
- **XLOOKUP num curso em português**: o gênero pede o nome da versão em português (PROCX, SOMASE, SEERRO); o inglês
  só entre parênteses na explicação.
Resultado (r21): as fórmulas das 4 aulas apontam as colunas certas e todos os números conferem com a planilha.
Limite conhecido: preços do cadastro são sorteados na faixa da coluna (uma cafeteira pode custar R$ 3.238).
