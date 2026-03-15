import type { CourseLanguage, CourseLevel, UserLessonProgressStatus } from "@prisma/client";

export type EnrollmentSummary = {
  id: string;
  userId: string;
  courseVariantId: string;
  progressPercent: number;
  lastLessonId: string | null;
  startedAt: string;
  completedAt: string | null;
  updatedAt: string;
  course: {
    variantId: string;
    familySlug: string;
    title: string;
    language: CourseLanguage;
    level: CourseLevel;
    versionStatus: "draft" | "partial" | "published" | "archived" | "failed";
    lessonCount: number;
  };
};

export type EnrollmentListResult = {
  items: EnrollmentSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type EnrollmentLessonProgress = {
  lessonId: string;
  status: UserLessonProgressStatus;
  consumedSeconds: number;
  completedAt: string | null;
};

export type EnrollmentDetail = EnrollmentSummary & {
  lessonProgress: EnrollmentLessonProgress[];
};

export type EnsureEnrollmentInput = {
  userId: string;
  courseVariantId: string;
};

export type UpdateLessonProgressInput = {
  enrollmentId: string;
  userId: string;
  lessonId: string;
  status?: UserLessonProgressStatus;
  consumedSeconds?: number;
};

export type UpdateLessonProgressResult = {
  enrollmentId: string;
  lessonId: string;
  status: UserLessonProgressStatus;
  consumedSeconds: number;
  progressPercent: number;
  completedAt: string | null;
};

export interface EnrollmentRepositoryPort {
  ensureEnrollment(input: EnsureEnrollmentInput): Promise<EnrollmentSummary>;
  listUserEnrollments(input: { userId: string; page: number; pageSize: number }): Promise<EnrollmentListResult>;
  getEnrollmentByVariant(input: { userId: string; courseVariantId: string }): Promise<EnrollmentDetail | null>;
  updateLessonProgress(input: UpdateLessonProgressInput): Promise<UpdateLessonProgressResult>;
}
