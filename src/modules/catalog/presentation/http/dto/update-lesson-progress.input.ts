import type { UserLessonProgressStatus } from "@prisma/client";
import { parseResourceId } from "@/shared/validation/parse-id";
import { validationError } from "@/shared/kernel/http-error-mapper";

const ALLOWED_STATUS: UserLessonProgressStatus[] = ["not_started", "in_progress", "completed"];

export function parseUpdateLessonProgressInput(body: unknown): {
  lessonId: string;
  status?: UserLessonProgressStatus;
  consumedSeconds?: number;
  userId?: string;
} {
  if (!body || typeof body !== "object") {
    throw validationError("payload invalido.");
  }

  const payload = body as Record<string, unknown>;
  const statusRaw = String(payload.status ?? "").trim();
  const status = statusRaw ? (statusRaw as UserLessonProgressStatus) : undefined;

  if (status && !ALLOWED_STATUS.includes(status)) {
    throw validationError("status invalido.");
  }

  const consumedRaw = payload.consumedSeconds;
  let consumedSeconds: number | undefined;
  if (consumedRaw !== undefined && consumedRaw !== null && consumedRaw !== "") {
    const parsed = Number(consumedRaw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw validationError("consumedSeconds deve ser inteiro maior ou igual a 0.");
    }
    consumedSeconds = parsed;
  }

  return {
    lessonId: parseResourceId(payload.lessonId, "lessonId"),
    status,
    consumedSeconds,
    userId: String(payload.userId ?? "").trim() || undefined
  };
}
