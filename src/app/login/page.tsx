import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  SIMPLE_AUTH_COOKIE_NAME,
  SIMPLE_AUTH_INVALID_CREDENTIALS,
  isSimpleAuthEnabled,
  resolveSafeNextPath
} from "@/lib/simple-auth";

type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;

function readParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function LoginPage({ searchParams }: { searchParams?: PageSearchParams }) {
  if (!isSimpleAuthEnabled()) {
    redirect("/");
  }

  const session = (await cookies()).get(SIMPLE_AUTH_COOKIE_NAME)?.value;
  if (session) {
    redirect("/");
  }

  const resolved = searchParams ? await searchParams : {};
  const error = readParam(resolved, "error");
  const next = resolveSafeNextPath(readParam(resolved, "next"));

  return (
    <main className="mx-auto flex min-h-[80vh] w-full max-w-md items-center justify-center">
      <section className="w-full rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.06)]">
        <header className="mb-5 space-y-1">
          <h1 className="text-2xl font-semibold text-zinc-900">Entrar</h1>
          <p className="text-sm text-zinc-600">Use login e senha para acessar o sistema.</p>
        </header>

        <form action="/api/auth/login" method="POST" className="space-y-3">
          <input type="hidden" name="next" value={next} />
          <div className="space-y-1">
            <label htmlFor="username" className="text-xs font-medium text-zinc-600">
              Usuario
            </label>
            <input
              id="username"
              name="username"
              type="text"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-emerald-500"
              required
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="password" className="text-xs font-medium text-zinc-600">
              Senha
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-emerald-500"
              required
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 transition-colors hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
          >
            Entrar
          </button>
        </form>

        {error === SIMPLE_AUTH_INVALID_CREDENTIALS ? (
          <p className="mt-3 text-sm text-red-600">Credenciais invalidas.</p>
        ) : null}
      </section>
    </main>
  );
}
