import type { CourseScope } from "@/lib/types/course";

export const GPT_4_1_MINI_MODEL = "gpt-4.1-mini";
export const GPT_5_MODEL = "gpt-5";

export function resolveCoursePlanModel(scope: CourseScope): string {
  if (scope === "large") return GPT_5_MODEL;
  return GPT_4_1_MINI_MODEL;
}

export function resolveSubstepsModel(scope: CourseScope): string {
  if (scope === "small") return GPT_4_1_MINI_MODEL;
  return GPT_5_MODEL;
}
