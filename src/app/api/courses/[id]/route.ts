import { prisma } from "@/shared/infra/prisma/client";
import { parseResourceId } from "@/shared/validation/parse-id";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const variantId = parseResourceId(id, "id");

    const variant = await prisma.courseVariant.findUnique({
      where: { id: variantId },
      select: {
        id: true,
        title: true,
        description: true,
        level: true,
        language: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        currentVersion: {
          select: {
            generatedTitle: true,
            generatedSummary: true,
            modules: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                title: true,
                sortOrder: true,
                lessons: {
                  orderBy: { sortOrder: "asc" },
                  select: {
                    id: true,
                    title: true,
                    sortOrder: true,
                    status: true
                  }
                }
              }
            }
          }
        }
      }
    });

    if (!variant) {
      return Response.json({ error: "Curso nao encontrado." }, { status: 404 });
    }

    return Response.json({
      course: {
        ...variant,
        title: variant.currentVersion?.generatedTitle || variant.title,
        description: variant.currentVersion?.generatedSummary || variant.description
      }
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const variantId = parseResourceId(id, "id");

    const existing = await prisma.courseVariant.findUnique({
      where: { id: variantId },
      select: { id: true }
    });

    if (!existing) {
      return Response.json({ error: "Curso nao encontrado." }, { status: 404 });
    }

    await prisma.courseVariant.update({
      where: { id: variantId },
      data: { status: "archived" }
    });

    return Response.json({ ok: true });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
