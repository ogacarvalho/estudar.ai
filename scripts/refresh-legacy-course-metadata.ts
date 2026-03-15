import { prisma } from "../src/shared/infra/prisma/client";

const PROMPT_PREFIX = "Curso gerado por IA a partir do prompt:";

async function main() {
  const variants = await prisma.courseVariant.findMany({
    where: {
      status: "active",
      description: { startsWith: PROMPT_PREFIX },
      currentVersion: {
        is: {
          status: { in: ["partial", "published"] }
        }
      }
    },
    select: {
      id: true,
      level: true,
      currentVersion: {
        select: {
          id: true,
          versionNumber: true,
          generatedTitle: true,
          generatedSummary: true
        }
      }
    }
  });

  let queued = 0;
  for (const variant of variants) {
    if (variant.currentVersion?.generatedTitle && variant.currentVersion.generatedSummary) {
      continue;
    }

    const model = variant.level === "advanced" ? "gpt-5" : "gpt-4.1-mini";
    const idempotencyKey = `outline:course_variant:${variant.id}:refresh`;

    await prisma.generationJob.upsert({
      where: { idempotencyKey },
      create: {
        targetType: "course_variant",
        targetId: variant.id,
        stage: "outline",
        status: "pending",
        provider: "openai",
        model,
        maxAttempts: 5,
        priority: 2,
        idempotencyKey
      },
      update: {
        status: "pending",
        error: null,
        lastError: null,
        lockedAt: null,
        lockedBy: null,
        availableAt: new Date(),
        model
      }
    });
    queued += 1;
  }

  console.log(
    JSON.stringify(
      {
        totalCandidates: variants.length,
        queued
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
