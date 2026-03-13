import { getUnlockedPhaseOrder } from "@/modules/learning/domain/policies/progress.policy";

export type PhaseUnlockInput = {
  phases: Array<{
    id: string;
    order: number;
    steps: Array<{ isCompleted: boolean }>;
  }>;
  currentPhaseId: string;
};

export function isPhaseUnlockedById(input: PhaseUnlockInput): boolean {
  const ordered = [...input.phases].sort((a, b) => a.order - b.order);
  const current = ordered.find((phase) => phase.id === input.currentPhaseId);
  if (!current) return false;

  const unlockedOrder = getUnlockedPhaseOrder(ordered);
  return current.order <= unlockedOrder;
}
