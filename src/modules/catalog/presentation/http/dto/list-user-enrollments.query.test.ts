import { describe, expect, it } from "vitest";
import { parseListUserEnrollmentsQuery } from "@/modules/catalog/presentation/http/dto/list-user-enrollments.query";

describe("parseListUserEnrollmentsQuery", () => {
  it("parses valid query", () => {
    const parsed = parseListUserEnrollmentsQuery(
      new URLSearchParams({
        page: "2",
        pageSize: "15"
      })
    );

    expect(parsed).toEqual({
      page: 2,
      pageSize: 15
    });
  });

  it("applies defaults", () => {
    const parsed = parseListUserEnrollmentsQuery(new URLSearchParams());
    expect(parsed).toEqual({ page: 1, pageSize: 20 });
  });

  it("throws for invalid page", () => {
    expect(() => parseListUserEnrollmentsQuery(new URLSearchParams({ page: "0" }))).toThrowError(
      "page deve ser maior ou igual a 1."
    );
  });
});
