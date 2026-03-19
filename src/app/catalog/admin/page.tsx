import Link from "next/link";
import { CatalogAdminConsole } from "@/components/catalog/admin/catalog-admin-console";

export default function CatalogAdminPage() {
  return (
    <main className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 md:px-6">
      <header className="space-y-2">
        <Link href="/catalog" className="text-sm text-zinc-600 hover:text-zinc-900">
          ← Voltar ao catalogo
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">Catalog Admin</p>
        <h1 className="text-3xl font-semibold text-zinc-900">Operacao do Catalogo</h1>
        <p className="text-sm text-zinc-600">
          Painel operacional para seed, jobs, publicacao, QA e monitoramento de geracao lazy.
        </p>
      </header>

      <CatalogAdminConsole />
    </main>
  );
}
