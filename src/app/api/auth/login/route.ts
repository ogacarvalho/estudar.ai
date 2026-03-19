import { NextResponse } from "next/server";
import {
  SIMPLE_AUTH_COOKIE_NAME,
  SIMPLE_AUTH_INVALID_CREDENTIALS,
  buildLoginPath,
  createSimpleAuthSessionValue,
  getSimpleAuthCookieOptions,
  isSimpleAuthEnabled,
  isValidSimpleAuthCredentials,
  resolveSafeNextPath
} from "@/lib/simple-auth";
import { redirectWithRelativeLocation } from "@/lib/http-redirect";

export async function POST(request: Request) {
  if (!isSimpleAuthEnabled()) {
    return redirectWithRelativeLocation("/", 303);
  }

  const formData = await request.formData();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = resolveSafeNextPath(String(formData.get("next") ?? "/"));

  if (!isValidSimpleAuthCredentials(username, password)) {
    return redirectWithRelativeLocation(
      buildLoginPath({ next, error: SIMPLE_AUTH_INVALID_CREDENTIALS }),
      303
    );
  }

  const response = redirectWithRelativeLocation(next, 303);
  const sessionValue = await createSimpleAuthSessionValue();
  response.cookies.set({
    name: SIMPLE_AUTH_COOKIE_NAME,
    value: sessionValue,
    ...getSimpleAuthCookieOptions()
  });
  return response;
}
