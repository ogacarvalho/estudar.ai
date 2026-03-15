import { NextResponse } from "next/server";
import { GetEnrollmentByVariantUseCase } from "@/modules/catalog/application/use-cases/get-enrollment-by-variant.use-case";
import { PrismaEnrollmentRepository } from "@/modules/catalog/infrastructure/persistence/prisma-enrollment.repository";
import { parseGetEnrollmentByVariantQuery } from "@/modules/catalog/presentation/http/dto/get-enrollment-by-variant.query";
import { parseCatalogUserId } from "@/modules/catalog/presentation/http/dto/catalog-user-id.input";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaEnrollmentRepository();
const useCase = new GetEnrollmentByVariantUseCase(repository);

export async function getEnrollmentByVariantController(request: Request): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const input = parseGetEnrollmentByVariantQuery(searchParams);
    const userId = parseCatalogUserId(request);
    const output = await useCase.execute({
      userId,
      courseVariantId: input.courseVariantId
    });
    return NextResponse.json({ enrollment: output });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
