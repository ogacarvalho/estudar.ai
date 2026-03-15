import { describe, expect, it } from "vitest";
import { parseGetEnrollmentByVariantQuery } from "@/modules/catalog/presentation/http/dto/get-enrollment-by-variant.query";

describe("parseGetEnrollmentByVariantQuery", () => {
  it("parses courseVariantId", () => {
    const parsed = parseGetEnrollmentByVariantQuery(new URLSearchParams({ courseVariantId: "variant_1" }));
    expect(parsed).toEqual({ courseVariantId: "variant_1" });
  });

  it("throws when missing", () => {
    expect(() => parseGetEnrollmentByVariantQuery(new URLSearchParams())).toThrowError(
      "courseVariantId invalido."
    );
  });
});
