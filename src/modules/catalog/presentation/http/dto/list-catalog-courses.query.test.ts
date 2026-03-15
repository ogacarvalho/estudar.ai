import { describe, expect, it } from "vitest";
import { parseListCatalogCoursesQuery } from "@/modules/catalog/presentation/http/dto/list-catalog-courses.query";

describe("parseListCatalogCoursesQuery", () => {
  it("parses valid filters", () => {
    const searchParams = new URLSearchParams({
      q: "dotnet",
      category: "tecnologia",
      language: "pt",
      level: "basic",
      page: "2",
      pageSize: "12"
    });

    const parsed = parseListCatalogCoursesQuery(searchParams);

    expect(parsed).toEqual({
      q: "dotnet",
      category: "tecnologia",
      language: "pt",
      level: "basic",
      page: 2,
      pageSize: 12
    });
  });

  it("applies defaults when params are absent", () => {
    const parsed = parseListCatalogCoursesQuery(new URLSearchParams());

    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(24);
    expect(parsed.language).toBeUndefined();
    expect(parsed.level).toBeUndefined();
  });

  it("throws for invalid language", () => {
    expect(() =>
      parseListCatalogCoursesQuery(new URLSearchParams({ language: "de" }))
    ).toThrowError("language invalido.");
  });
});
