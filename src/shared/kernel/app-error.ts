export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "FORBIDDEN"
  | "UNAUTHORIZED"
  | "EXTERNAL_SERVICE_ERROR"
  | "INTERNAL_ERROR"
  | "COURSE_NOT_FOUND"
  | "STEP_NOT_FOUND"
  | "LESSON_NODE_NOT_FOUND"
  | "LESSON_ASSET_NOT_FOUND"
  | "PHASE_LOCKED"
  | "SUBSTEPS_GENERATION_IN_PROGRESS"
  | "CONTENT_GENERATION_IN_PROGRESS"
  | "LESSON_ASSET_GENERATION_IN_PROGRESS"
  | "STEP_CONTENT_INCOMPLETE";

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;
  readonly cause?: unknown;

  constructor(params: {
    code: AppErrorCode;
    message: string;
    statusCode?: number;
    details?: unknown;
    cause?: unknown;
  }) {
    super(params.message);
    this.name = "AppError";
    this.code = params.code;
    this.statusCode = params.statusCode ?? 400;
    this.details = params.details;
    this.cause = params.cause;
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  const message = error instanceof Error ? error.message : "Erro interno inesperado.";
  return new AppError({
    code: "INTERNAL_ERROR",
    statusCode: 500,
    message,
    cause: error
  });
}
