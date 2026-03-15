import type { CourseLanguage, CourseLevel } from "@prisma/client";

export type CatalogCourseFilters = {
  q?: string;
  language?: CourseLanguage;
  level?: CourseLevel;
  categorySlug?: string;
  page: number;
  pageSize: number;
};

export type CatalogCourseListItem = {
  variantId: string;
  familySlug: string;
  title: string;
  description: string;
  language: CourseLanguage;
  level: CourseLevel;
  status: "draft" | "active" | "archived";
  versionStatus: "draft" | "partial" | "published" | "archived" | "failed";
  publishedAt: string | null;
  moduleCount: number;
  lessonCount: number;
  categories: Array<{
    id: string;
    slug: string;
    name: string;
    path: string;
    isPrimary: boolean;
  }>;
};

export type CatalogCourseListResult = {
  items: CatalogCourseListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type CatalogCourseDetail = {
  variantId: string;
  familySlug: string;
  title: string;
  description: string;
  language: CourseLanguage;
  level: CourseLevel;
  status: "draft" | "active" | "archived";
  versionStatus: "draft" | "partial" | "published" | "archived" | "failed";
  publishedAt: string | null;
  categories: Array<{
    id: string;
    slug: string;
    name: string;
    path: string;
    isPrimary: boolean;
  }>;
  modules: Array<{
    id: string;
    title: string;
    sortOrder: number;
    lessons: Array<{
      id: string;
      title: string;
      sortOrder: number;
      status: "draft" | "active" | "archived";
      markdownPreview: string | null;
      ttsStatus: "idle" | "running" | "succeeded" | "failed" | null;
      audioUrl: string | null;
      pdfUrl: string | null;
      epubUrl: string | null;
    }>;
  }>;
};

export interface CatalogRepositoryPort {
  listPublishedVariants(filters: CatalogCourseFilters): Promise<CatalogCourseListResult>;
  getPublishedVariantById(variantId: string): Promise<CatalogCourseDetail | null>;
}
