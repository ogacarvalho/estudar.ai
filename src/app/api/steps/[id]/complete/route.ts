import { completeStepController } from "@/modules/learning/presentation/http/controllers/complete-step.controller";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return completeStepController(id);
}
