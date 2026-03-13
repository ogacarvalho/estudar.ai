import { describe, expect, it } from "vitest";
import { calculateProgress, getUnlockedPhaseOrder } from "@/modules/learning/domain/policies/progress.policy";

describe("progress.policy", () => {
  it("calcula progresso corretamente", () => {
    const result = calculateProgress([
      { steps: [{ isCompleted: true }, { isCompleted: false }] },
      { steps: [{ isCompleted: true }] }
    ]);

    expect(result).toEqual({
      totalSteps: 3,
      completedSteps: 2,
      percent: 67
    });
  });

  it("conta progresso parcial por subetapas geradas", () => {
    const result = calculateProgress([
      {
        steps: [
          {
            isCompleted: false,
            lessonNodes: [
              { content: { contentJson: { ok: true } } },
              { content: null }
            ]
          },
          {
            isCompleted: false,
            lessonNodes: [{ content: null }, { content: null }]
          }
        ]
      }
    ]);

    expect(result).toEqual({
      totalSteps: 2,
      completedSteps: 0,
      percent: 25
    });
  });

  it("desbloqueia proxima fase apenas quando fase anterior completa", () => {
    const unlocked = getUnlockedPhaseOrder([
      { order: 1, steps: [{ isCompleted: true }, { isCompleted: true }] },
      { order: 2, steps: [{ isCompleted: false }] },
      { order: 3, steps: [{ isCompleted: false }] }
    ]);

    expect(unlocked).toBe(2);
  });
});
