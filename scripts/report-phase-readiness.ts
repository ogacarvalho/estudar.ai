import { prisma } from "../src/shared/infra/prisma/client";
import { buildPhaseReadinessReport } from "../src/modules/catalog/application/services/phase-readiness-report";

function isDatabaseUnavailableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("Can't reach database server") ||
    message.includes("P1001") ||
    message.includes("ECONNREFUSED")
  );
}

async function main(): Promise<void> {
  const report = await buildPhaseReadinessReport();

  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    if (isDatabaseUnavailableError(error)) {
      console.log(
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            status: "db_unavailable",
            error: "Nao foi possivel conectar ao banco em DATABASE_URL.",
            details: message,
            nextAction:
              "Inicie o banco (ex: `make up`) e rode novamente `npm run report:phases`."
          },
          null,
          2
        )
      );
    } else {
      console.error(`[report-phase-readiness] erro: ${message}`);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
