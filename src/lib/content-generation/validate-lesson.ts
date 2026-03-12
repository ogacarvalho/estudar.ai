import { validateLesson as validate } from "@/lib/validation/course";
import type { LessonContent } from "@/lib/types/lesson";

export function validateLesson(lesson: LessonContent): LessonContent {
  return validate(lesson);
}
