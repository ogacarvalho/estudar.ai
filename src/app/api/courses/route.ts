import { NextResponse } from "next/server";
import { createCourse } from "@/lib/course-generation/create-course";
import { parseGenerateCourseInput } from "@/lib/validation/course";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = parseGenerateCourseInput(body);
    const course = await createCourse(input);

    return NextResponse.json({ course }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao gerar curso.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
