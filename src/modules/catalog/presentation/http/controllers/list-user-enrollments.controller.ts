import { NextResponse } from "next/server";
import { ListUserEnrollmentsUseCase } from "@/modules/catalog/application/use-cases/list-user-enrollments.use-case";
import { PrismaEnrollmentRepository } from "@/modules/catalog/infrastructure/persistence/prisma-enrollment.repository";
import { parseListUserEnrollmentsQuery } from "@/modules/catalog/presentation/http/dto/list-user-enrollments.query";
import { parseCatalogUserId } from "@/modules/catalog/presentation/http/dto/catalog-user-id.input";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaEnrollmentRepository();
const useCase = new ListUserEnrollmentsUseCase(repository);

export async function listUserEnrollmentsController(request: Request): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const input = parseListUserEnrollmentsQuery(searchParams);
    const userId = parseCatalogUserId(request);
    const output = await useCase.execute({
      userId,
      page: input.page,
      pageSize: input.pageSize
    });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
