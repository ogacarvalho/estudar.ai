import { describe, expect, it } from "vitest";
import { parseRichContent } from "@/components/lesson/rich-content";

describe("parseRichContent", () => {
  it("keeps plain text as a single text part", () => {
    const result = parseRichContent("Texto simples sem bloco de codigo.");

    expect(result).toEqual([{ type: "text", value: "Texto simples sem bloco de codigo." }]);
  });

  it("splits text and fenced code blocks preserving order", () => {
    const result = parseRichContent("Intro.\n```ts\nconst x = 1;\n```\nFim.");

    expect(result).toEqual([
      { type: "text", value: "Intro." },
      { type: "code", value: "const x = 1;" },
      { type: "text", value: "Fim." }
    ]);
  });

  it("supports multiple code blocks", () => {
    const result = parseRichContent("A\n```js\n1\n```\nB\n```py\n2\n```\nC");

    expect(result).toEqual([
      { type: "text", value: "A" },
      { type: "code", value: "1" },
      { type: "text", value: "B" },
      { type: "code", value: "2" },
      { type: "text", value: "C" }
    ]);
  });
});
