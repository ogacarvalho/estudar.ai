#!/usr/bin/env python3
"""Exporta um curso do banco local como markdown legível (roteiro + aulas geradas), para avaliação de qualidade.

Uso: scripts/curso-md.py <curso_id> [--so-roteiro] > curso.md
Requer o container do banco (courseai-banco) rodando.
"""
import json
import subprocess
import sys


def consultar(sql: str) -> str:
    return subprocess.run(
        ["docker", "exec", "courseai-banco", "psql", "-U", "courseai", "-d", "courseai", "-tAc", sql],
        check=True, capture_output=True, text=True,
    ).stdout.strip()


def bloco_md(b: dict) -> str:
    t = b.get("tipo")
    if t == "texto":
        return b["markdown"]
    if t == "passo_a_passo":
        linhas = [f"**{b.get('titulo') or 'Passo a passo'}**"]
        for i, p in enumerate(b["passos"], 1):
            linhas.append(f"{i}. **{p['titulo']}** — {p['descricao']}" + (f" _(dica: {p['dica']})_" if p.get("dica") else ""))
        return "\n".join(linhas)
    if t == "lista_materiais":
        return f"**{b['titulo']}**\n" + "\n".join(
            f"- {i['nome']}" + (f" — {i['quantidade']}" if i.get("quantidade") else "") + (f" ({i['observacao']})" if i.get("observacao") else "")
            for i in b["itens"])
    if t == "codigo":
        return f"```{b['linguagem']}\n{b['codigo']}\n```\n{b['explicacao']}"
    if t == "formula":
        return f"$$ {b['latex']} $$ — {b['leitura']}. {b['explicacao']}"
    if t == "exemplo_resolvido":
        return f"**Exemplo:** {b['enunciado']}\n" + "\n".join(f"- {p}" for p in b["passos"]) + f"\n**Resposta:** {b['resposta']}"
    if t == "exercicio":
        alt = "\n".join(f"  - {a}" for a in (b.get("alternativas") or []))
        return f"**Exercício ({b['modalidade']}):** {b['enunciado']}\n{alt}\n> Resposta: {b['resposta']} — {b['explicacao']}"
    if t == "tabela":
        cab = "| " + " | ".join(b["colunas"]) + " |\n|" + "---|" * len(b["colunas"])
        return (f"**{b['titulo']}**\n" if b.get("titulo") else "") + cab + "\n" + "\n".join("| " + " | ".join(l) + " |" for l in b["linhas"])
    if t == "atalhos":
        return "**Atalhos:**\n" + "\n".join(f"- {i['acao']}: Win {i.get('windows') or '—'} · Mac {i.get('mac') or '—'}" for i in b["itens"])
    if t == "vocabulario":
        return "**Vocabulário:**\n" + "\n".join(f"- {i['termo']} = {i['traducao']}" + (f" ({i['exemplo']})" if i.get("exemplo") else "") for i in b["itens"])
    if t == "dialogo":
        return "**Diálogo:**\n" + "\n".join(f"- {f['personagem']}: {f['texto']}" + (f" ({f['traducao']})" if f.get("traducao") else "") for f in b["falas"])
    if t in ("dica", "alerta"):
        return f"> **{t.upper()}{' ' + b['nivel'] if b.get('nivel') else ''}:** {b['texto']}"
    if t == "diagrama":
        return f"```mermaid\n{b['mermaid']}\n```\n_{b['legenda']}_"
    if t == "imagem":
        return f"[IMAGEM {b['estilo']}: {b['legenda']}]"
    if t == "resumo":
        return "**Resumo:**\n" + "\n".join(f"- {p}" for p in b["pontos"])
    if t == "checklist":
        return "**Checklist:**\n" + "\n".join(f"- [ ] {i}" for i in b["itens"])
    return f"[{t}] {json.dumps(b, ensure_ascii=False)}"


def main() -> None:
    curso_id = sys.argv[1]
    so_roteiro = "--so-roteiro" in sys.argv
    curso = json.loads(consultar(f"""
        SELECT jsonb_build_object('titulo', titulo, 'pedido', pedido_original, 'config', config_ia, 'custo', custo_usd,
                                  'roteiro', roteiro_json)
        FROM courseai.curso WHERE id = '{curso_id}'"""))
    r = curso["roteiro"]
    print(f"# {r['titulo']}\n\nPedido: {curso['pedido']} · Variante: {(curso['config'] or {}).get('rotulo', '—')} · Custo: US$ {curso['custo']}\n")
    print(f"**Descrição:** {r['descricao']}\n\n**Público:** {r['publico_alvo']}\n\n**Pré-requisitos:** {'; '.join(r['pre_requisitos'])}\n")
    print("**Objetivos:**\n" + "\n".join(f"- {o}" for o in r["objetivos"]) + "\n")
    if r.get("ficha_do_curso"):
        print("**Ficha do curso:**\n" + "\n".join(f"- {f}" for f in r["ficha_do_curso"]) + "\n")
    for i, m in enumerate(r["modulos"], 1):
        print(f"## Módulo {i}: {m['titulo']}\n_{m['objetivo']}_\n")
        for j, a in enumerate(m["aulas"], 1):
            print(f"### {i}.{j} {a['titulo']} ({a['minutos_estimados']} min · mídia {a['midia']['tipo']})")
            print(f"- Objetivo: {a['objetivo']}\n- Conceitos: {'; '.join(a['conceitos_chave'])}\n- Blocos: {', '.join(a['blocos_planejados'])}")
            print(f"- Exemplos: {'; '.join(a['exemplos_sugeridos'])}\n- Notas: {a['notas_para_redator']}\n")

    if so_roteiro:
        return
    aulas = consultar(f"""
        SELECT coalesce(jsonb_agg(jsonb_build_object('rotulo', m.ordem || '.' || a.ordem, 'titulo', a.titulo, 'conteudo', a.conteudo_json)
                                  ORDER BY m.ordem, a.ordem), '[]')
        FROM courseai.aula a JOIN courseai.modulo m ON m.id = a.modulo_id
        WHERE m.curso_id = '{curso_id}' AND a.status = 'pronta'""")
    for a in json.loads(aulas):
        print(f"\n---\n\n# AULA {a['rotulo']} — {a['titulo']}\n")
        for b in a["conteudo"]["blocos"]:
            print(bloco_md(b) + "\n")


if __name__ == "__main__":
    main()
