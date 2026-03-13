import { generateSubstepsController } from "@/modules/learning/presentation/http/controllers/generate-substeps.controller";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return generateSubstepsController(id);
}
