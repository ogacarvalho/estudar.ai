import { NextResponse, type NextRequest } from "next/server";
import { buildLoginPath, isAuthenticatedRequest, isPublicAuthPath, isSimpleAuthEnabled } from "@/lib/simple-auth";

export async function middleware(request: NextRequest) {
  if (!isSimpleAuthEnabled()) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (isPublicAuthPath(pathname)) {
    return NextResponse.next();
  }

  const authenticated = await isAuthenticatedRequest(request);
  if (authenticated) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  const nextPath = `${pathname}${search || ""}`;
  const location = buildLoginPath({ next: nextPath });
  return NextResponse.redirect(new URL(location, request.url), 307);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)"
  ]
};
