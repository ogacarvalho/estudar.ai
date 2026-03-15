import { describe, expect, it } from "vitest";
import { parseCreateGenerationJobInput } from "@/modules/generation/presentation/http/dto/create-generation-job.input";

describe("parseCreateGenerationJobInput", () => {
  it("aceita payload minimo valido", () => {
    const parsed = parseCreateGenerationJobInput({
      targetType: "course_version",
      targetId: "cv_123",
      stage: "outline"
    });

    expect(parsed.targetType).toBe("course_version");
    expect(parsed.targetId).toBe("cv_123");
    expect(parsed.stage).toBe("outline");
    expect(parsed.maxAttempts).toBe(5);
    expect(parsed.priority).toBe(0);
  });

  it("rejeita stage invalido", () => {
    expect(() =>
      parseCreateGenerationJobInput({
        targetType: "course_version",
        targetId: "cv_123",
        stage: "unknown"
      })
    ).toThrow("stage invalido");
  });

  it("rejeita maxAttempts fora da faixa", () => {
    expect(() =>
      parseCreateGenerationJobInput({
        targetType: "course_version",
        targetId: "cv_123",
        stage: "outline",
        maxAttempts: 0
      })
    ).toThrow("maxAttempts deve estar entre 1 e 20");
  });
});
