import type { NextRequest } from "next/server";

export const SIMPLE_AUTH_COOKIE_NAME = "simple_auth_session";
export const SIMPLE_AUTH_INVALID_CREDENTIALS = "invalid_credentials";
export const SIMPLE_AUTH_PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/logout"] as const;
const SIMPLE_AUTH_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

type SimpleAuthConfig = {
  enabled: boolean;
  username: string;
  password: string;
  secret: string;
};

function parseBooleanEnv(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return undefined;
}

export function getSimpleAuthConfig(): SimpleAuthConfig {
  const enabledByEnv = parseBooleanEnv(process.env.SIMPLE_AUTH_ENABLED);

  return {
    enabled: enabledByEnv ?? true,
    username: (process.env.SIMPLE_AUTH_USERNAME || "admin").trim(),
    password: process.env.SIMPLE_AUTH_PASSWORD || "admin123",
    secret: process.env.SIMPLE_AUTH_SECRET || "change-me-auth-secret"
  };
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return toHex(new Uint8Array(hashBuffer));
}

export function isSimpleAuthEnabled(): boolean {
  return getSimpleAuthConfig().enabled;
}

export function isPublicAuthPath(pathname: string): boolean {
  return SIMPLE_AUTH_PUBLIC_PATHS.includes(pathname as (typeof SIMPLE_AUTH_PUBLIC_PATHS)[number]);
}

export function isValidSimpleAuthCredentials(username: string, password: string): boolean {
  const config = getSimpleAuthConfig();
  return username === config.username && password === config.password;
}

export async function createSimpleAuthSessionValue(): Promise<string> {
  const config = getSimpleAuthConfig();
  return sha256Hex(`${config.username}:${config.password}:${config.secret}`);
}

export async function isAuthenticatedRequest(request: NextRequest): Promise<boolean> {
  if (!isSimpleAuthEnabled()) return true;
  const cookieValue = request.cookies.get(SIMPLE_AUTH_COOKIE_NAME)?.value;
  if (!cookieValue) return false;
  const expected = await createSimpleAuthSessionValue();
  return cookieValue === expected;
}

export function resolveSafeNextPath(nextParam: string | null | undefined): string {
  if (!nextParam) return "/";
  if (!nextParam.startsWith("/")) return "/";
  if (nextParam.startsWith("//")) return "/";
  return nextParam;
}

export function buildLoginPath(input?: { next?: string; error?: string }): string {
  const searchParams = new URLSearchParams();
  const next = resolveSafeNextPath(input?.next);
  if (next && next !== "/") {
    searchParams.set("next", next);
  }
  if (input?.error) {
    searchParams.set("error", input.error);
  }
  const query = searchParams.toString();
  return query ? `/login?${query}` : "/login";
}

export function getSimpleAuthCookieOptions(maxAge = SIMPLE_AUTH_SESSION_MAX_AGE_SECONDS): {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
} {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge
  };
}
