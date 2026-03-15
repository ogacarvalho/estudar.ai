import { createGenerationJobController } from "@/modules/generation/presentation/http/controllers/create-generation-job.controller";

export async function POST(request: Request) {
  return createGenerationJobController(request);
}
