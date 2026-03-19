import { NextResponse } from "next/server";

export function redirectWithRelativeLocation(path: string, status = 303): NextResponse {
  return new NextResponse(null, {
    status,
    headers: {
      Location: path
    }
  });
}
