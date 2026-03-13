import { describe, expect, it } from "vitest";
import { parseGenerateLessonContentInput } from "@/modules/learning/presentation/http/dto/generate-lesson-content.input";
import { AppError } from "@/shared/kernel/app-error";

describe("parseGenerateLessonContentInput", () => {
  it("aceita payload vazio", () => {
    expect(parseGenerateLessonContentInput({})).toEqual({});
  });

  it("valida provider invalido", () => {
    expect(() =>
      parseGenerateLessonContentInput({
        ai: { provider: "foo", model: "xpto" }
      })
    ).toThrow(AppError);
  });

  it("parseia provider/model validos", () => {
    const result = parseGenerateLessonContentInput({
      ai: { provider: "openai", model: "gpt-4.1-mini" }
    });

    expect(result).toEqual({
      ai: { provider: "openai", model: "gpt-4.1-mini" }
    });
  });
});

