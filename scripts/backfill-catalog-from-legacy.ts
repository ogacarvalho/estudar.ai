import { createHash } from "node:crypto";
import { prisma } from "../src/shared/infra/prisma/client";

function toSlug(value: string): string {
  const base = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "curso";
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function scopeToLevel(scope: "small" | "medium" | "large"): "basic" | "medium" | "advanced" {
  if (scope === "small") return "basic";
  if (scope === "large") return "advanced";
  return "medium";
}

function lessonMarkdownFromLegacyNodes(input: {
  stepTitle: string;
  stepDescription: string;
  nodes: Array<{
    title: string;
    objective: string;
    content: { contentRaw: string | null; contentJson: unknown | null } | null;
  }>;
}): string {
  const lines: string[] = [];
  lines.push(`# ${input.stepTitle}`);
  lines.push("");
  lines.push(input.stepDescription || "Conteudo migrado do modelo legado.");

  input.nodes.forEach((node, index) => {
    lines.push("");
    lines.push(`## ${index + 1}. ${node.title}`);
    if (node.objective) {
      lines.push("");
      lines.push(`Objetivo: ${node.objective}`);
    }

    const raw = normalizeText(String(node.content?.contentRaw || ""));
    if (raw) {
      lines.push("");
      lines.push(raw);
      return;
    }

    if (node.content?.contentJson) {
      lines.push("");
      lines.push("```json");
      lines.push(JSON.stringify(node.content.contentJson, null, 2));
      lines.push("```");
      return;
    }

    lines.push("");
    lines.push("Conteudo ainda nao gerado no legado.");
  });

  return lines.join("\n");
}

async function main() {
  const courses = await prisma.course.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      phases: {
        orderBy: { order: "asc" },
        include: {
          steps: {
            orderBy: { order: "asc" },
            include: {
              lessonNodes: {
                orderBy: { order: "asc" },
                include: { content: true }
              }
            }
          }
        }
      }
    }
  });

  let migratedFamilies = 0;
  let migratedVariants = 0;
  let migratedVersions = 0;

  for (const course of courses) {
    const baseSlug = toSlug(course.title);
    const slug = `${baseSlug}-${course.id.slice(0, 8)}`;

    const family = await prisma.courseFamily.upsert({
      where: { slug },
      create: {
        slug,
        status: "active"
      },
      update: {
        status: "active"
      }
    });

    migratedFamilies += 1;

    const variant = await prisma.courseVariant.upsert({
      where: {
        familyId_language_level: {
          familyId: family.id,
          language: "pt",
          level: scopeToLevel(course.scope)
        }
      },
      create: {
        familyId: family.id,
        language: "pt",
        level: scopeToLevel(course.scope),
        title: course.title,
        description: course.summary,
        status: "active"
      },
      update: {
        title: course.title,
        description: course.summary,
        status: "active"
      }
    });

    migratedVariants += 1;

    const existingVersion = await prisma.courseVersion.findFirst({
      where: { variantId: variant.id, versionNumber: 1 },
      select: { id: true }
    });

    if (existingVersion) {
      await prisma.courseVariant.update({
        where: { id: variant.id },
        data: { currentVersionId: existingVersion.id }
      });
      continue;
    }

    const renderedPrompt = normalizeText(`${course.title}. ${course.summary}`);
    const normalizedPrompt = renderedPrompt.toLowerCase();
    const generationPrompt = await prisma.generationPrompt.create({
      data: {
        renderedPrompt,
        normalizedPrompt,
        promptHash: hash(normalizedPrompt),
        titleNormalized: normalizeText(course.title).toLowerCase(),
        language: variant.language,
        level: variant.level,
        categoryId: family.primaryCategoryId
      }
    });

    const outlineHash = hash(
      JSON.stringify({
        title: course.title,
        summary: course.summary,
        phases: course.phases.map((phase) => ({
          title: phase.title,
          steps: phase.steps.map((step) => ({ title: step.title }))
        }))
      })
    );

    const version = await prisma.courseVersion.create({
      data: {
        variantId: variant.id,
        versionNumber: 1,
        sourcePromptId: generationPrompt.id,
        outlineHash,
        status: "published",
        generationStage: "cover",
        publishedAt: course.createdAt,
        modules: {
          create: course.phases.map((phase, phaseIndex) => ({
            title: phase.title,
            sortOrder: phaseIndex + 1,
            lessons: {
              create: phase.steps.map((step, stepIndex) => ({
                title: step.title,
                sortOrder: stepIndex + 1,
                status: step.isCompleted ? "active" : "draft",
                content: {
                  create: {
                    markdown: lessonMarkdownFromLegacyNodes({
                      stepTitle: step.title,
                      stepDescription: step.description,
                      nodes: step.lessonNodes.map((node) => ({
                        title: node.title,
                        objective: node.objective,
                        content: node.content
                          ? {
                              contentRaw: node.content.contentRaw,
                              contentJson: node.content.contentJson
                            }
                          : null
                      }))
                    }),
                    ttsStatus: "idle"
                  }
                }
              }))
            }
          }))
        }
      }
    });

    await prisma.courseVariant.update({
      where: { id: variant.id },
      data: {
        currentVersionId: version.id,
        status: "active"
      }
    });

    migratedVersions += 1;
  }

  console.log(
    JSON.stringify(
      {
        totalCourses: courses.length,
        migratedFamilies,
        migratedVariants,
        migratedVersions
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[backfill-catalog] erro: ${message}`);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
