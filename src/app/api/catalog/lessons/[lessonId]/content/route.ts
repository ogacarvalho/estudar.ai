import { prisma } from "@/shared/infra/prisma/client";
import { parseResourceId } from "@/shared/validation/parse-id";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

export async function GET(_: Request, context: { params: Promise<{ lessonId: string }> }) {
  try {
    const { lessonId } = await context.params;
    const parsedLessonId = parseResourceId(lessonId, "lessonId");

    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: parsedLessonId },
      select: {
        id: true,
        title: true,
        status: true,
        content: {
          select: {
            markdown: true
          }
        }
      }
    });

    if (!lesson || lesson.status === "archived") {
      return Response.json({ error: "Licao nao encontrada." }, { status: 404 });
    }

    return Response.json({
      lesson: {
        id: lesson.id,
        title: lesson.title,
        markdown: lesson.content?.markdown || null
      }
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
