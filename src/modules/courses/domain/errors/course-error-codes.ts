export const COURSE_ERROR_CODES = {
  COURSE_NOT_FOUND: "COURSE_NOT_FOUND"
} as const;

export type CourseErrorCode = (typeof COURSE_ERROR_CODES)[keyof typeof COURSE_ERROR_CODES];

