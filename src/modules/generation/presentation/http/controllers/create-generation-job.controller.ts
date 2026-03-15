import { NextResponse } from "next/server";
import { CreateGenerationJobUseCase } from "@/modules/generation/application/use-cases/create-generation-job.use-case";
import { PrismaGenerationJobRepository } from "@/modules/generation/infrastructure/persistence/prisma-generation-job.repository";
import { parseCreateGenerationJobInput } from "@/modules/generation/presentation/http/dto/create-generation-job.input";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaGenerationJobRepository();
const useCase = new CreateGenerationJobUseCase(repository);

export async function createGenerationJobController(request: Request): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const input = parseCreateGenerationJobInput(body);
    const output = await useCase.execute(input);
    return NextResponse.json(output, { status: 202 });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
