import type { CourseScope, LessonDepth } from "@/lib/types/course";

export function decideLessonDepth(input: {
  courseScope: CourseScope;
  phaseEstimatedDepth: LessonDepth;
  stepOrder: number;
  totalStepsInPhase: number;
}): LessonDepth {
  if (input.phaseEstimatedDepth === "deep") return "deep";

  if (input.courseScope === "large") {
    if (input.stepOrder === 1 || input.stepOrder === input.totalStepsInPhase) return "deep";
    return "normal";
  }

  if (input.courseScope === "small") {
    return input.stepOrder === 1 ? "normal" : "light";
  }

  if (input.stepOrder === 1 || input.stepOrder === input.totalStepsInPhase) {
    return "normal";
  }

  return "light";
}
