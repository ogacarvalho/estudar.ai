import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import type {
  CatalogCourseDetail,
  CatalogCourseFilters,
  CatalogCourseListItem,
  CatalogCourseListResult,
  CatalogRepositoryPort
} from "@/modules/catalog/application/ports/catalog-repository.port";

export class PrismaCatalogRepository implements CatalogRepositoryPort {
  async listPublishedVariants(filters: CatalogCourseFilters): Promise<CatalogCourseListResult> {
    const where: Prisma.CourseVariantWhereInput = {
      status: "active",
      currentVersion: {
        is: {
          status: { in: ["partial", "published"] }
        }
      }
    };

    if (filters.q) {
      where.OR = [
        { title: { contains: filters.q, mode: "insensitive" } },
        { description: { contains: filters.q, mode: "insensitive" } }
      ];
    }

    if (filters.language) {
      where.language = filters.language;
    }

    if (filters.level) {
      where.level = filters.level;
    }

    if (filters.categorySlug) {
      where.family = {
        is: {
          OR: [
            { primaryCategory: { is: { slug: filters.categorySlug } } },
            {
              categories: {
                some: {
                  category: { slug: filters.categorySlug }
                }
              }
            }
          ]
        }
      };
    }

    const skip = (filters.page - 1) * filters.pageSize;

    const [total, variants] = await Promise.all([
      prisma.courseVariant.count({ where }),
      prisma.courseVariant.findMany({
        where,
        skip,
        take: filters.pageSize,
        orderBy: [{ currentVersion: { publishedAt: "desc" } }, { createdAt: "desc" }],
        select: {
          id: true,
          title: true,
          description: true,
          language: true,
          level: true,
          status: true,
          family: {
            select: {
              slug: true,
              primaryCategory: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  path: true
                }
              },
              categories: {
                select: {
                  isPrimary: true,
                  category: {
                    select: {
                      id: true,
                      slug: true,
                      name: true,
                      path: true
                    }
                  }
                }
              }
            }
          },
          currentVersion: {
            select: {
              status: true,
              publishedAt: true,
              generatedTitle: true,
              generatedSummary: true,
              modules: {
                select: {
                  id: true,
                  _count: {
                    select: { lessons: true }
                  }
                }
              }
            }
          }
        }
      })
    ]);

    const items: CatalogCourseListItem[] = variants.map((variant) => {
      const moduleCount = variant.currentVersion?.modules.length ?? 0;
      const lessonCount =
        variant.currentVersion?.modules.reduce((sum, module) => sum + module._count.lessons, 0) ?? 0;

      const linkedCategories = variant.family.categories.map((link) => ({
        id: link.category.id,
        slug: link.category.slug,
        name: link.category.name,
        path: link.category.path,
        isPrimary: link.isPrimary
      }));

      if (
        variant.family.primaryCategory &&
        !linkedCategories.find((category) => category.id === variant.family.primaryCategory?.id)
      ) {
        linkedCategories.unshift({
          id: variant.family.primaryCategory.id,
          slug: variant.family.primaryCategory.slug,
          name: variant.family.primaryCategory.name,
          path: variant.family.primaryCategory.path,
          isPrimary: true
        });
      }

      return {
        variantId: variant.id,
        familySlug: variant.family.slug,
        title: variant.currentVersion?.generatedTitle || variant.title,
        description: variant.currentVersion?.generatedSummary || variant.description,
        language: variant.language,
        level: variant.level,
        status: variant.status,
        versionStatus: variant.currentVersion?.status ?? "draft",
        publishedAt: variant.currentVersion?.publishedAt ? variant.currentVersion.publishedAt.toISOString() : null,
        moduleCount,
        lessonCount,
        categories: linkedCategories
      };
    });

    return {
      items,
      total,
      page: filters.page,
      pageSize: filters.pageSize,
      totalPages: Math.max(1, Math.ceil(total / filters.pageSize))
    };
  }

  async getPublishedVariantById(variantId: string): Promise<CatalogCourseDetail | null> {
    const variant = await prisma.courseVariant.findFirst({
      where: {
        id: variantId,
        status: "active",
        currentVersion: {
          is: {
            status: { in: ["partial", "published"] }
          }
        }
      },
      select: {
        id: true,
        title: true,
        description: true,
        language: true,
        level: true,
        status: true,
        family: {
          select: {
            slug: true,
            primaryCategory: {
              select: {
                id: true,
                slug: true,
                name: true,
                path: true
              }
            },
            categories: {
              select: {
                isPrimary: true,
                category: {
                  select: {
                    id: true,
                    slug: true,
                    name: true,
                    path: true
                  }
                }
              }
            }
          }
        },
        currentVersion: {
          select: {
            status: true,
            publishedAt: true,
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
                    status: true,
                    content: {
                      select: {
                        markdown: true,
                        ttsStatus: true,
                        audioAsset: {
                          select: {
                            publicUrl: true
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    if (!variant || !variant.currentVersion) return null;

    const linkedCategories = variant.family.categories.map((link) => ({
      id: link.category.id,
      slug: link.category.slug,
      name: link.category.name,
      path: link.category.path,
      isPrimary: link.isPrimary
    }));

    if (
      variant.family.primaryCategory &&
      !linkedCategories.find((category) => category.id === variant.family.primaryCategory?.id)
    ) {
      linkedCategories.unshift({
        id: variant.family.primaryCategory.id,
        slug: variant.family.primaryCategory.slug,
        name: variant.family.primaryCategory.name,
        path: variant.family.primaryCategory.path,
        isPrimary: true
      });
    }

    const lessonIds = variant.currentVersion.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id));

    const exportAssets = lessonIds.length
      ? await prisma.asset.findMany({
          where: {
            kind: { in: ["pdf", "epub"] },
            status: "succeeded",
            createdByJob: {
              is: {
                targetType: "lesson_export",
                targetId: { in: lessonIds },
                stage: "tts",
                status: "succeeded"
              }
            }
          },
          select: {
            kind: true,
            publicUrl: true,
            createdByJob: {
              select: {
                targetId: true
              }
            },
            createdAt: true
          },
          orderBy: { createdAt: "desc" }
        })
      : [];

    const exportByLesson = new Map<string, { pdfUrl: string | null; epubUrl: string | null }>();
    for (const asset of exportAssets) {
      const lessonId = asset.createdByJob?.targetId;
      if (!lessonId) continue;
      if (!exportByLesson.has(lessonId)) {
        exportByLesson.set(lessonId, { pdfUrl: null, epubUrl: null });
      }
      const current = exportByLesson.get(lessonId)!;
      const url = asset.publicUrl || null;
      if (!url) continue;
      if (asset.kind === "pdf" && !current.pdfUrl) current.pdfUrl = url;
      if (asset.kind === "epub" && !current.epubUrl) current.epubUrl = url;
    }

    return {
      variantId: variant.id,
      familySlug: variant.family.slug,
      title: variant.currentVersion.generatedTitle || variant.title,
      description: variant.currentVersion.generatedSummary || variant.description,
      language: variant.language,
      level: variant.level,
      status: variant.status,
      versionStatus: variant.currentVersion.status,
      publishedAt: variant.currentVersion.publishedAt ? variant.currentVersion.publishedAt.toISOString() : null,
      categories: linkedCategories,
      modules: variant.currentVersion.modules.map((module) => ({
        id: module.id,
        title: module.title,
        sortOrder: module.sortOrder,
        lessons: module.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          sortOrder: lesson.sortOrder,
          status: lesson.status,
          markdownPreview: lesson.content?.markdown?.slice(0, 220) || null,
          ttsStatus: lesson.content?.ttsStatus ?? null,
          audioUrl: lesson.content?.audioAsset?.publicUrl || null,
          pdfUrl: exportByLesson.get(lesson.id)?.pdfUrl || null,
          epubUrl: exportByLesson.get(lesson.id)?.epubUrl || null
        }))
      }))
    };
  }
}
