# Templates de gênero

Cada arquivo `.md` desta pasta define um **gênero de curso**. Na subida, o backend lê os arquivos e grava na tabela `genero` (seed idempotente: se o conteúdo mudou, `versao` incrementa).

Criar um gênero novo = criar um arquivo aqui. Nenhum código muda.

## Formato

```markdown
---
slug: culinaria                     # identificador único, minúsculo, com hífen
nome: Culinária                     # nome exibido
descricao: >                        # usado pela TRIAGEM para escolher o gênero
  Receitas, técnicas de cozinha...
blocos_extras: [lista_materiais, passo_a_passo]   # além dos blocos base
arquivo_pratica: true                # opcional: cursos praticam num arquivo de dados (planilha);
                                     # um papel próprio monta a base depois do roteiro
estilo_imagem: >                    # sufixo anexado a todo prompt de imagem do gênero
  Fotografia gastronômica, luz natural...
---

## Orientações para o roteiro
(entra no prompt da etapa ROTEIRO)

## Orientações para o redator
(entra no prompt da etapa AULA)

## Evitar
(entra nos dois prompts)
```

## Como escrever um template (arquitetura de 08/11/2026)
- O template orienta **o que** é bom para o gênero (cenário típico, formatos que combinam, o que o aluno precisa ver,
  como praticar, armadilhas de precisão), nunca um esqueleto fixo de aula: a variedade vem do roteiro.
- Prática, revisão de aulas anteriores, abertura e resumo com gancho são **partes fixas** da arquitetura: não é preciso
  pedir exercícios nem resumo no template.
- Avisos gerais (conteúdo educativo, não substitui profissional) vão no campo `aviso` do curso, dito uma vez;
  alertas de risco só na aula em que o risco aparece.
- Pronúncia (idiomas) só no bloco `pronuncia`; nunca peça "aproximação em português".

## Blocos base (permitidos em todos os gêneros)

`texto`, `dica`, `alerta`, `tabela`, `diagrama`, `imagem`, `resumo`, `checklist`

`blocos_permitidos` no banco = blocos base + `blocos_extras`. Catálogo completo em `docs/GERACAO.md` §6.

## Gêneros

| # | Slug | Nome |
|---|---|---|
| 1 | `programacao` | Programação |
| 2 | `ferramentas-software` | Ferramentas de software |
| 3 | `tecnologia-infraestrutura` | Tecnologia e infraestrutura |
| 4 | `exatas` | Exatas |
| 5 | `ciencias-naturais` | Ciências naturais |
| 6 | `humanidades` | Humanidades |
| 7 | `idiomas` | Idiomas |
| 8 | `culinaria` | Culinária |
| 9 | `artesanato-casa` | Artesanato, casa e jardim |
| 10 | `oficios-tecnicos` | Ofícios técnicos |
| 11 | `negocios-gestao` | Negócios e gestão |
| 12 | `marketing-vendas` | Marketing e vendas |
| 13 | `financas` | Finanças |
| 14 | `direito-normas` | Direito e normas |
| 15 | `saude-bem-estar` | Saúde e bem-estar |
| 16 | `musica` | Música |
| 17 | `design-artes-visuais` | Design e artes visuais |
| 18 | `fotografia-video` | Fotografia e vídeo |
| 19 | `desenvolvimento-pessoal` | Desenvolvimento pessoal e carreira |
| 20 | `geral` | Geral (gênero padrão quando nenhum outro se encaixa) |
