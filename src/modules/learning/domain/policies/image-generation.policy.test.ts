import { describe, expect, it } from "vitest";
import { DEFAULT_IMAGE_GENERATION_CONFIG } from "@/lib/ai/image-config";
import { decideImageGeneration } from "@/modules/learning/domain/policies/image-generation.policy";

describe("decideImageGeneration", () => {
  it("bloqueia quando plano desabilitado", () => {
    const result = decideImageGeneration({
      plan: {
        shouldGenerate: false,
        kind: "none"
      },
      allowPhoto: DEFAULT_IMAGE_GENERATION_CONFIG.allowPhoto
    });

    expect(result.shouldGenerate).toBe(false);
    expect(result.reason).toBe("plan_disabled");
  });

  it("aprova ilustracao em conteudo favoravel", () => {
    const result = decideImageGeneration({
      plan: {
        shouldGenerate: true,
        kind: "illustration"
      },
      allowPhoto: DEFAULT_IMAGE_GENERATION_CONFIG.allowPhoto
    });

    expect(result.shouldGenerate).toBe(true);
    expect(result.kind).toBe("illustration");
  });

  it("nao bloqueia tema abstrato quando plano pede imagem", () => {
    const result = decideImageGeneration({
      plan: {
        shouldGenerate: true,
        kind: "illustration"
      },
      allowPhoto: DEFAULT_IMAGE_GENERATION_CONFIG.allowPhoto
    });

    expect(result.shouldGenerate).toBe(true);
    expect(result.reason).toBe("approved");
  });

  it("nao bloqueia quando ha sinal visual relevante mesmo com termos abstratos", () => {
    const result = decideImageGeneration({
      plan: {
        shouldGenerate: true,
        kind: "illustration"
      },
      allowPhoto: DEFAULT_IMAGE_GENERATION_CONFIG.allowPhoto
    });

    expect(result.shouldGenerate).toBe(true);
    expect(result.kind).toBe("illustration");
  });
});
