import { describe, expect, it } from "vitest";
import {
  GPT_4_1_MINI_MODEL,
  GPT_5_MODEL,
  resolveCoursePlanModel,
  resolveSubstepsModel
} from "@/lib/ai/model-routing";

describe("model-routing", () => {
  it("resolve modelo de plano por scope", () => {
    expect(resolveCoursePlanModel("small")).toBe(GPT_4_1_MINI_MODEL);
    expect(resolveCoursePlanModel("medium")).toBe(GPT_4_1_MINI_MODEL);
    expect(resolveCoursePlanModel("large")).toBe(GPT_5_MODEL);
  });

  it("resolve modelo de subetapas por scope", () => {
    expect(resolveSubstepsModel("small")).toBe(GPT_4_1_MINI_MODEL);
    expect(resolveSubstepsModel("medium")).toBe(GPT_5_MODEL);
    expect(resolveSubstepsModel("large")).toBe(GPT_5_MODEL);
  });
});
