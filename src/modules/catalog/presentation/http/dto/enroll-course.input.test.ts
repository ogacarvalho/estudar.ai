import { describe, expect, it } from "vitest";
import { parseEnrollCourseInput } from "@/modules/catalog/presentation/http/dto/enroll-course.input";

describe("parseEnrollCourseInput", () => {
  it("parses valid payload", () => {
    const parsed = parseEnrollCourseInput({
      courseVariantId: "variant_1",
      userId: "user_1"
    });

    expect(parsed).toEqual({
      courseVariantId: "variant_1",
      userId: "user_1"
    });
  });

  it("throws for invalid payload", () => {
    expect(() => parseEnrollCourseInput(null)).toThrowError("payload invalido.");
  });
});
