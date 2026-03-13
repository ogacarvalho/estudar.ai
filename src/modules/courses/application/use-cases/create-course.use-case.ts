import { createCourse as createCourseLegacy } from "@/lib/course-generation/create-course";
import type { GenerateCourseInput } from "@/lib/types/course";

export type CreateCourseOutput = {
  course: Awaited<ReturnType<typeof createCourseLegacy>>;
};

export class CreateCourseUseCase {
  async execute(input: GenerateCourseInput): Promise<CreateCourseOutput> {
    const course = await createCourseLegacy(input);
    return { course };
  }
}

