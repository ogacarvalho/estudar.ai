import { SIMPLE_AUTH_COOKIE_NAME, buildLoginPath, getSimpleAuthCookieOptions } from "@/lib/simple-auth";
import { redirectWithRelativeLocation } from "@/lib/http-redirect";

export async function POST() {
  const response = redirectWithRelativeLocation(buildLoginPath(), 303);
  response.cookies.set({
    name: SIMPLE_AUTH_COOKIE_NAME,
    value: "",
    ...getSimpleAuthCookieOptions(0)
  });
  return response;
}
