import { NextResponse } from "next/server";
import { AppError, toAppError } from "@/shared/kernel/app-error";

export function mapErrorToHttpResponse(error: unknown): NextResponse {
  const appError = toAppError(error);

  if (appError.code === "INTERNAL_ERROR") {
    return NextResponse.json(
      {
        error: "Erro interno.",
        code: appError.code
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      error: appError.message,
      code: appError.code,
      details: appError.details
    },
    { status: appError.statusCode }
  );
}

export function validationError(message: string, details?: unknown): AppError {
  return new AppError({
    code: "VALIDATION_ERROR",
    message,
    details,
    statusCode: 400
  });
}

