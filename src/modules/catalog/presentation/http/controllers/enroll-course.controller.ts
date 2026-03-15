import { NextResponse } from "next/server";
import { EnrollUserInCourseUseCase } from "@/modules/catalog/application/use-cases/enroll-user-in-course.use-case";
import { PrismaEnrollmentRepository } from "@/modules/catalog/infrastructure/persistence/prisma-enrollment.repository";
import { parseCatalogUserId } from "@/modules/catalog/presentation/http/dto/catalog-user-id.input";
import { parseEnrollCourseInput } from "@/modules/catalog/presentation/http/dto/enroll-course.input";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaEnrollmentRepository();
const useCase = new EnrollUserInCourseUseCase(repository);

export async function enrollCourseController(request: Request): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const input = parseEnrollCourseInput(body);
    const userId = parseCatalogUserId(request, input.userId);
    const output = await useCase.execute({
      userId,
      courseVariantId: input.courseVariantId
    });
    return NextResponse.json(output, { status: 201 });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
