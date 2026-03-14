import { describe, expect, it } from "vitest";
import { shouldCompactOnTransitionEnd } from "@/components/step/hooks/use-node-card-compaction";

describe("shouldCompactOnTransitionEnd", () => {
  it("returns true when transition finished on active node with content", () => {
    const result = shouldCompactOnTransitionEnd({
      propertyName: "grid-template-rows",
      hasContent: true,
      activeNodeId: "node-1",
      nodeId: "node-1"
    });

    expect(result).toBe(true);
  });

  it("returns false when transition property is different", () => {
    const result = shouldCompactOnTransitionEnd({
      propertyName: "opacity",
      hasContent: true,
      activeNodeId: "node-1",
      nodeId: "node-1"
    });

    expect(result).toBe(false);
  });

  it("returns false when node has no content", () => {
    const result = shouldCompactOnTransitionEnd({
      propertyName: "grid-template-rows",
      hasContent: false,
      activeNodeId: "node-1",
      nodeId: "node-1"
    });

    expect(result).toBe(false);
  });

  it("returns false when transitioned node is not the active one", () => {
    const result = shouldCompactOnTransitionEnd({
      propertyName: "grid-template-rows",
      hasContent: true,
      activeNodeId: "node-1",
      nodeId: "node-2"
    });

    expect(result).toBe(false);
  });
});
