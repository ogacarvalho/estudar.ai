# Produto — CourseAI (MVP fase 2)

Atualizado em: 2026-11-08
Origem: planejamento do dono + decisões tomadas em revisão.

## 1. Proposta

Plataforma de cursos online gerados por IA. Cada curso é uma **imersão básica/intermediária** num tema: um primeiro contato amigável antes de um curso "de verdade", ou um curso sob medida para um tema que não existe em lugar nenhum (ex.: "Gestão administrativa para hostels no Brasil").

Princípio: **simplificar ao máximo** código, recursos e custo.

## 2. Papéis e planos

| Papel | Pode |
|---|---|
| **Free** | Ver e fazer cursos públicos da comunidade. Emitir certificado dos cursos concluídos. |
| **Assinante** (R$ 99/mês) | Tudo do Free + gerar **5 cursos por mês**, escolher se cada curso é público ou privado, baixar PDF e áudio dos próprios cursos concluídos (pode compartilhar ou vender). |
| **Administrador** | Tudo do Assinante + gerar cursos da plataforma; re-gerar e completar cursos da plataforma ou próprios; arquivar qualquer curso (moderação); inspecionar qualquer curso. |

- Plano (`free`/`assinante`) é um campo do usuário; `admin` é um papel.
- **Cobrança fica para depois da validação**: no MVP o admin ativa o plano manualmente.

### 2.1 Acesso do administrador aos cursos de outras pessoas
Decisão de 08/11/2026: o admin **enxerga** todos os cursos (moderação, suporte, custo e qualidade), mas não tem acesso livre aos cursos dos usuários.
- **Curso privado de outra pessoa** (ou publicado e ainda incompleto): **somente leitura**. O admin vê a página do curso e usa o Inspecionar, mas não abre aulas, não gera conteúdo e não se inscreve.
- **Alterações** só onde é necessário: arquivar qualquer curso (moderação). Re-gerar, completar, publicar e gerar PDF/audiolivro ficam restritos aos cursos da plataforma e aos do próprio admin.
- **Registro**: ver, inspecionar, exportar ou arquivar o curso de outra pessoa fica anotado em `acesso_admin` (quem, quando, o quê), visível no Inspecionar.
- **Fora do caminho comum**: cursos privados de outros não aparecem na biblioteca nem na aba lateral do admin; ele só chega por link direto.
- **Transparência**: os termos de uso, quando existirem, devem dizer que a equipe pode acessar os cursos para suporte, segurança e melhoria de qualidade.

## 3. Cursos

### 3.1 Origem e visibilidade
- Todo curso tem **origem**: `plataforma` (gerado pelo admin) ou `usuario` (gerado por assinante). A interface exibe essa distinção.
- Curso de assinante nasce **privado**. Publicar é uma ação explícita.
- **Publicar = completar.** Ao publicar, o curso inteiro entra na fila de geração e só aparece na comunidade quando estiver 100% gerado. Com isso, o usuário Free nunca dispara custo de geração.

### 3.2 Tamanho
- Não existe mais pequeno/médio/grande. O tamanho é **único e dinâmico**: o roteiro escolhe entre **3 e 20 aulas** (1 a 6 módulos), conforme o tema. A plataforma é de cursos **pequenos e médios**: um tema pontual (ex.: pão de queijo) vira um curso rápido de 3 a 6 aulas; um tema amplo, um curso médio. Serve tanto a quem consome cursos rápidos quanto a quem cria cursos para vender.
- **Teto de custo: US$ 1,00 por curso** (IA de texto + imagens), medido e aplicado pelo sistema.

### 3.3 Gêneros
- Cursos de programação, culinária e matemática têm formatos diferentes. Cada curso pertence a um **gênero**, e o gênero define o formato pedagógico e os tipos de bloco usados nas aulas.
- Gêneros são **dados (templates)**, não código. Criar um gênero novo = cadastrar um template. Ver `docs/GERACAO.md` e `generos/`.

### 3.4 Conteúdo das aulas
- Uma aula é uma sequência de **blocos** (texto, passo a passo, código, fórmula, exercício, ingredientes, diagrama, imagem, etc.).
- **Imagens**: equilíbrio entre **diagramas** (gerados como texto e renderizados em SVG, custo ~zero) e **imagens geradas por IA** (quando agregam: fotos de pratos, telas de software, objetos físicos). O roteiro decide onde cada uma entra, respeitando o orçamento.
- Exercícios são opcionais e dependem do gênero.
- **Toda aula tem áudio** (narração), gerado sob demanda na primeira vez que alguém ouve e depois reaproveitado.

### 3.5 Geração preguiçosa
- Ao criar o curso, o sistema gera só o **roteiro** (estrutura completa e detalhada).
- Cada aula é gerada **quando o dono a abre**, com pré-carga da próxima aula para não haver espera.
- O admin pode mandar **completar** um curso (gerar tudo) via fila.

### 3.6 Similaridade e moderação
- Antes de gerar, o pedido passa por uma **triagem**: bloqueia temas maliciosos e procura cursos iguais ou muito parecidos.
- Se encontrar, exibe um modal (fade leve) com os cursos sugeridos para o usuário se inscrever.
- Todo curso guarda internamente **palavras-chave** e **título canônico**, usados no cálculo de similaridade por score.

### 3.7 Re-gerar
Duas ações distintas, **só em cursos da plataforma ou do próprio admin, e só quando não há inscritos além dele**:
- **Re-gerar conteúdo**: mantém a estrutura (módulos/aulas) e refaz o texto das aulas.
- **Re-gerar roteiro**: refaz a estrutura inteira (nova versão; conteúdo anterior descartado).

### 3.8 Deletar
- Sempre **arquivamento** (exclusão lógica).
- Assinante dono pode arquivar o próprio curso **se não houver outros inscritos**.
- Admin pode arquivar qualquer curso.

## 4. Derivados (sempre em fila, só com o curso 100% gerado)
- **PDF** do curso (assinante dono / admin), com identidade própria (09/11/2026): a cor vem da capa (cálculo, sem
  IA), capa de página inteira, sobre o curso e sumário clicável, abertura de cada módulo com imagem, cada aula em
  página nova (rótulo "Aula 2.3", cabeçalho com curso e módulo), diagramas desenhados como no site, exercícios só com
  a pergunta (linhas para escrever nas questões abertas) e gabarito no fim de cada módulo, contracapa. O arquivo
  baixa com o título do curso no nome.
- **Audiolivro** (junção dos áudios das aulas) (assinante dono / admin).
- **Certificado** (qualquer usuário que concluiu o curso):
  - nome completo (pedido na emissão do primeiro certificado, não no cadastro);
  - carga horária estimada e temas abordados;
  - **código de verificação** com URL pública de autenticidade;
  - aviso de certificado livre, sem reconhecimento oficial.

## 5. Experiência do usuário

- **Minimalista, estilo Apple**: poucos botões, interface limpa, transições suaves de fade in/out, sensação premium.
- **Dois temas**: escuro (cinza escuro + verde esmeralda) e claro (branco gelo + verde esmeralda). O verde é reservado a ações e detalhes.
- **Tudo padronizado** por tokens de design (tempos de fade, sombras, raios, espaçamentos).

### 5.1 Trilha
1. **Login** com e-mail e senha (depois: login social e autenticação em dois fatores).
2. **Assinante** cai na tela **Gerar**: página limpa com um campo central estilo Google. Um botão "Biblioteca" troca para a biblioteca com transição fluida.
3. **Free** cai direto na **Biblioteca**: "Meus cursos" (inscritos) e "Comunidade" (todos os cursos públicos).
4. **Aba lateral "Cursos"**, parcialmente oculta: lista dos cursos inscritos, troca de tema e gerenciamento de cada curso.
5. Opções de gerenciamento conforme o papel em relação ao curso:
   - **Free**: desinscrever; baixar certificado (bloqueado até concluir).
   - **Assinante**: desinscrever; arquivar se for dono e não houver outros inscritos; baixar PDF e áudio (só curso completo); publicar/despublicar.
   - **Admin**: desinscrever; re-gerar roteiro ou conteúdo e completar (cursos da plataforma ou próprios); arquivar; inspecionar.
6. **Iniciar / Continuar** curso.
7. **Barra de progresso** do curso ao entrar.
8. Cada **módulo só libera após concluir o anterior**.
9. **Modo leitura**: abre em tela cheia e mostra **só o texto** (sem imagens, diagramas, calculadora, modelos e
   atividades), grande e agradável, com opção de ouvir. Esc sai da tela cheia e do modo leitura de uma vez.
10. Ao concluir: **certificado**.

## 6. Recursos de experiência (decisão de 08/11/2026)

Princípio: **enriquecer o estudo, nunca pressionar**. Nada de sequência de dias, metas, pontos, ranking, revisão
espaçada ou flashcards. Cada recurso precisa ajudar quem estuda a entender, guardar ou aplicar o conteúdo.
Custo baixo: o que puder sai do schema do roteiro e da aula (sem chamada extra) ou roda só no navegador.

### 6.1 Selecionar um trecho
Selecionar texto numa aula (tela normal ou modo leitura) abre um menu discreto, com fade:
- **Marcar**: marca-texto pessoal, que fica visível ao voltar à aula.
- **Anotar**: uma nota sua presa ao trecho.
- **Perguntar ao professor**: abre o professor com o trecho como contexto.
- **Explicar de outro jeito**: mais simples, com um exemplo ou com uma analogia, em um toque.

### 6.2 Professor
- Responde dúvidas sobre a aula enquanto a pessoa estuda, com a voz do curso. Conhece o roteiro e a aula aberta.
  Fora do tema, redireciona com gentileza.
- Disponível para **todos**, inclusive Free. **Dúvidas limitadas por dia** para controlar o custo
  (configurável: Free 10, assinante 40, admin sem limite). "Explicar de outro jeito" também conta como dúvida.
- Modelo barato (Haiku, esforço baixo), com o roteiro e a aula em cache. O custo vai para `uso_ia` (etapa
  `professor`) e **não** entra no orçamento de geração do curso.
- O histórico de dúvidas fica salvo por aula; qualquer resposta pode ser guardada no caderno.

### 6.3 Caderno
- Por curso: os trechos marcados, as notas e as respostas guardadas do professor, na ordem das aulas.
  Dá para editar e apagar, e cada item leva de volta à aula.
- Depois: exportar junto com o PDF estilizado.

### 6.4 Ferramentas práticas por gênero (novos blocos)
- **Calculadora**: a IA define as variáveis e a fórmula; o aluno troca os valores e vê o resultado na hora.
  Finanças, negócios, exatas.
- **Modelo**: um modelo para baixar dentro da aula (planilha CSV ou texto: checklist, roteiro de mensagem) para usar
  no dia a dia. Software/Excel, negócios, marketing. (O "kit do curso", que reunia os modelos na página do curso, foi
  removido em 08/11/2026: agregava pouco e poluía a página.)
- Depois: **modo mãos livres** (passo a passo em tela cheia com cronômetro, para culinária e artesanato) e
  **antes × depois** (design, fotografia).

### 6.5 Mais visual sem custo
- Mais tipos de diagrama (Mermaid): além de fluxograma, sequência, mapa mental e linha do tempo, também pizza,
  gráfico de barras/linhas e quadrante.
- **Mais imagens** (08/11/2026): cada aula do roteiro planeja uma lista de visuais (1 a 3: imagens e diagramas, na
  ordem em que aparecem). Quase toda aula tem pelo menos uma imagem; até 2 por aula e 12 por curso (antes: uma mídia
  por aula, imagem em até metade das aulas, máximo 6). Custo extra: cerca de US$ 0,06 a 0,10 por curso.
- **Ilustrações e animações** (08/11/2026): identidade visual por curso (mesmo estilo e mesmo personagem em todas
  as imagens), imagem de abertura larga em cada aula (com zoom lento), blocos que surgem ao rolar, diagramas e
  gráficos que se desenham ao aparecer (barras crescem, linhas e setas se desenham, fatias e nós em sequência),
  resultados da calculadora que contam até o novo valor e passo a passo em que o aluno marca os passos feitos.
  Tudo respeita "reduzir movimento" do sistema.
- **Mapa do curso**: o curso inteiro numa tela (um módulo por coluna, aulas com estado: feita, atual, bloqueada),
  aberto pelo botão "Mapa" na página do curso. Montado da estrutura, sem IA. (Um mapa mental em Mermaid foi testado
  e descartado: layout imprevisível e títulos cortados.)

### 6.6 Locutor (narração natural)
Quando alguém pede o áudio de uma aula pela primeira vez, um papel de **locutor** (Haiku, barato) reescreve a
aula para ser ouvida: números, siglas e símbolos por extenso, código descrito, tabelas narradas. O Kokoro lê
esse roteiro falado. Resolve a leitura errada sem regras de texto e destrava, depois, o **modo podcast**.
Palavras estrangeiras (qualquer idioma) chegam reescritas para a voz em português ("Hello" → "Rélou"): uma voz só,
sem depender das vozes estrangeiras do Kokoro. Cada palavra, sílaba e fala dos blocos de idioma tem um botão **ouvir**.
O dono escolhe a **voz do curso** em Gerenciar → Voz da narração (Dora, Alex ou Santa, com amostra da mesma frase),
até o curso começar: depois do primeiro áudio, todas as aulas seguem com a mesma voz.

### 6.7 Depois
Cartão de conclusão compartilhável, modo podcast, preferências de leitura (tamanho da letra,
espaçamento), busca no curso e no caderno, glossário inline.

### 6.8 Recursos por gênero (proposta de 08/11/2026)
**Aprovado e feito (08/11/2026):** pronúncia por leitura + botão ouvir (idiomas, §6.6), resultado do código
(`saida`, qualquer linguagem) e arquivo de prática (planilhas). Descartado: "pedir correção" ao professor (o
"Perguntar ao professor" já cobre). Rodar código de verdade fica para depois e só para linguagens que rodam no
navegador (JavaScript, HTML/CSS, Python, SQL); C#, Java etc. precisariam de servidor de execução.

Saiu da rodada 12 (QUALIDADE.md): cinco cursos feitos inteiros, como aluno. Tudo abaixo é gratuito ou quase (roda no
navegador, no Kokoro local ou numa chamada barata já existente).

**Já feito:** bloco de código com destaque de sintaxe, botão Copiar, nome amigável da linguagem e números de linha
(highlight.js carregado sob demanda, só com as linguagens da aula).

**Para todos os gêneros**
- **Espaço do aluno**: questões abertas e "preencha o seu" ganham um campo de resposta, guardado no caderno do curso.
  Na missão final, o aluno vê o que já produziu (no marketing: público, promessa, legenda, plano de 30 dias).
- **Professor corrige**: "Pedir correção" numa resposta aberta (modo novo do professor; conta como uma dúvida).
- **Copiar** em modelos de texto, mensagens e fórmulas.

**Programação**
- **Experimente**: código JavaScript/HTML/CSS roda numa área isolada (iframe sandbox), com o console e a página ao
  lado; o aluno edita e roda de novo. Python depois (Pyodide, carregado sob demanda).
- **Arquivos do projeto**: os arquivos iniciais da ficha (ex.: `index.html` com os ids usados nas aulas) para baixar.
- **Linhas destacadas**: a explicação aponta as linhas do código (campo no schema), e o código mostra o destaque.
- **Nome do arquivo** no bloco de código (campo `arquivo` no schema; o componente já está pronto para ele).

**Idiomas**
- **Ouvir** cada palavra do vocabulário, sílaba da pronúncia e fala do diálogo, na voz do idioma (Kokoro, com cache).
- **Diálogo como conversa**: balões alternados, tradução escondida até tocar, e um modo "ensaiar" em que a fala do
  aluno some e ele responde em voz alta.
- **Gravar e ouvir**: gravador no navegador para as práticas de fala (a missão do espanhol pede isso hoje).
- **Guia de bolso**: as frases e o vocabulário do curso numa página, para consultar na viagem (sem IA).

**Ferramentas de software (Excel/Sheets)**
- **Arquivo de prática real**: o roteiro descreve a base (colunas, valores possíveis, nº de linhas); o código gera a
  planilha de forma determinística e calcula os fatos (totais, contagens), que entram na ficha. Os números das aulas
  passam a vir dos dados, e o aluno baixa o mesmo arquivo. Resolve as contradições da rodada 12.
- **Fórmulas como bloco** (`codigo` com linguagem `excel` no template do gênero): destaque e Copiar.

**Marketing e negócios**
- **Conversa em balões** para scripts de atendimento (o mesmo componente do diálogo, sem marca de app).
- **Antes × depois**: dois textos lado a lado (legenda fraca × legenda que vende).

**Saúde, culinária, artesanato**
- **Modo mãos livres**: passo a passo em tela cheia, um passo por vez, com cronômetro (séries, descanso, tempo de
  forno) e narração do próximo passo. Sem metas nem pontos: só guia o que a aula já pede.
- **Registro do curso**: a tabela que a aula pede para anotar (ponto de partida, semana) vira uma tabela editável,
  guardada no caderno.

**Arquitetura (defeitos de conteúdo da rodada 12)**
- Imagens não dependem de texto escrito: o roteiro descreve cenas; o que precisa ser lido vira diagrama ou bloco.
- Contratos no schema: código só no bloco `codigo`, diálogo só no bloco `dialogo`.

## 7. Fora do escopo do MVP fase 2
- Cobrança automática (gateway de pagamento).
- Login social e 2FA (a base técnica já fica pronta).
- SEO / páginas públicas sem login.
- Tradução de cursos para outros idiomas.
- Armazenamento em nuvem (começa local, com a interface pronta para R2/S3).
