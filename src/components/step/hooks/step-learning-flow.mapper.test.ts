import { describe, expect, it } from "vitest";
import { mergeGeneratedNodeData } from "@/components/step/hooks/step-learning-flow.mapper";

describe("mergeGeneratedNodeData", () => {
  it("mapeia conteudo e imageAsset para o node alvo", () => {
    const baseNode = {
      id: "node-1",
      title: "Node",
      objective: "Obj",
      order: 1,
      depth: "normal" as const,
      expectedConcepts: [],
      content: null,
      imageAsset: null
    };

    const merged = mergeGeneratedNodeData({
      node: baseNode,
      targetNodeId: "node-1",
      content: {
        title: "Aula",
        objective: "Aprender",
        blocks: [{ type: "text", content: "Conteudo" }]
      },
      imageAsset: {
        id: "asset-1",
        kind: "illustration",
        url: "/generated-assets/a.png",
        altText: "Diagrama",
        caption: null,
        width: 768,
        height: 768
      }
    });

    expect(merged.content?.title).toBe("Aula");
    expect(merged.imageAsset?.url).toBe("/generated-assets/a.png");
  });
});
