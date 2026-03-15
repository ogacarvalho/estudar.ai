import { describe, expect, it } from "vitest";
import { parseUpdateLessonProgressInput } from "@/modules/catalog/presentation/http/dto/update-lesson-progress.input";

describe("parseUpdateLessonProgressInput", () => {
  it("parses valid payload", () => {
    const parsed = parseUpdateLessonProgressInput({
      lessonId: "lesson_1",
      status: "completed",
      consumedSeconds: 120
    });

    expect(parsed).toEqual({
      lessonId: "lesson_1",
      status: "completed",
      consumedSeconds: 120,
      userId: undefined
    });
  });

  it("throws for invalid status", () => {
    expect(() =>
      parseUpdateLessonProgressInput({
        lessonId: "lesson_1",
        status: "invalid"
      })
    ).toThrowError("status invalido.");
  });

  it("throws for negative consumedSeconds", () => {
    expect(() =>
      parseUpdateLessonProgressInput({
        lessonId: "lesson_1",
        consumedSeconds: -1
      })
    ).toThrowError("consumedSeconds deve ser inteiro maior ou igual a 0.");
  });
});
