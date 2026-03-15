"use client";

import { useEffect, useMemo, useState } from "react";

type JsonValue = Record<string, unknown> | Array<unknown> | string | number | boolean | null;

type RequestState = {
  loading: boolean;
  error: string | null;
  data: JsonValue | null;
};

const TOKEN_STORAGE_KEY = "catalog_admin_token";

function parseCommaList(input: string): string[] {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseLineList(input: string): string[] {
  return input
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function pretty(value: JsonValue | null): string {
  if (value === null) return "";
  return JSON.stringify(value, null, 2);
}

function useRequestState(): [RequestState, (next: Partial<RequestState>) => void] {
  const [state, setState] = useState<RequestState>({
    loading: false,
    error: null,
    data: null
  });

  function patch(next: Partial<RequestState>) {
    setState((prev) => ({ ...prev, ...next }));
  }

  return [state, patch];
}

export function CatalogAdminConsole() {
  const [adminToken, setAdminToken] = useState("");

  const [overview, setOverview] = useRequestState();
  const [phaseReadiness, setPhaseReadiness] = useRequestState();
  const [dedup, setDedup] = useRequestState();
  const [seedCatalog, setSeedCatalog] = useRequestState();
  const [batchOutline, setBatchOutline] = useRequestState();
  const [publishVariants, setPublishVariants] = useRequestState();
  const [promoteReady, setPromoteReady] = useRequestState();
  const [qaSample, setQaSample] = useRequestState();
  const [lazyStats, setLazyStats] = useRequestState();
  const [requeueFailedJobs, setRequeueFailedJobs] = useRequestState();
  const [requeueStuckJobs, setRequeueStuckJobs] = useRequestState();

  const [dedupMaxGroups, setDedupMaxGroups] = useState("30");
  const [lazyHours, setLazyHours] = useState("24");

  const [seedTopics, setSeedTopics] = useState("JavaScript\nTypeScript\n.NET\nPython\nPostgreSQL");
  const [seedLanguages, setSeedLanguages] = useState("pt,en,es");
  const [seedLevels, setSeedLevels] = useState("basic");
  const [seedCategorySlug, setSeedCategorySlug] = useState("");
  const [seedMaxTopics, setSeedMaxTopics] = useState("120");
  const [seedOnlyWithoutCurrentVersion, setSeedOnlyWithoutCurrentVersion] = useState(true);
  const [seedEnqueueOutline, setSeedEnqueueOutline] = useState(true);

  const [batchLimit, setBatchLimit] = useState("200");
  const [batchLanguage, setBatchLanguage] = useState("");
  const [batchLevel, setBatchLevel] = useState("");
  const [batchOnlyWithoutCurrentVersion, setBatchOnlyWithoutCurrentVersion] = useState(true);

  const [publishTargetStatus, setPublishTargetStatus] = useState<"partial" | "published">("partial");
  const [publishLimit, setPublishLimit] = useState("200");
  const [publishVariantIds, setPublishVariantIds] = useState("");

  const [promoteMinCoverage, setPromoteMinCoverage] = useState("60");
  const [promoteLimit, setPromoteLimit] = useState("200");
  const [promoteLanguage, setPromoteLanguage] = useState("");
  const [promoteLevel, setPromoteLevel] = useState("");
  const [promoteDryRun, setPromoteDryRun] = useState(true);

  const [qaSampleSize, setQaSampleSize] = useState("30");
  const [qaSeed, setQaSeed] = useState("");
  const [qaStatus, setQaStatus] = useState<"partial" | "published">("partial");
  const [qaLanguage, setQaLanguage] = useState("");
  const [qaLevel, setQaLevel] = useState("");

  const [requeueStage, setRequeueStage] = useState("");
  const [requeueTargetType, setRequeueTargetType] = useState("");
  const [requeueLimit, setRequeueLimit] = useState("200");
  const [requeueSinceHours, setRequeueSinceHours] = useState("168");
  const [requeueErrorLike, setRequeueErrorLike] = useState("");
  const [requeueIncludeCanceled, setRequeueIncludeCanceled] = useState(false);
  const [requeueResetAttempts, setRequeueResetAttempts] = useState(true);
  const [stuckStage, setStuckStage] = useState("");
  const [stuckTargetType, setStuckTargetType] = useState("");
  const [stuckLimit, setStuckLimit] = useState("200");
  const [stuckLockTimeoutMinutes, setStuckLockTimeoutMinutes] = useState("30");

  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (saved) setAdminToken(saved);
  }, []);

  useEffect(() => {
    localStorage.setItem(TOKEN_STORAGE_KEY, adminToken);
  }, [adminToken]);

  const canRun = useMemo(() => adminToken.trim().length > 0, [adminToken]);

  async function requestJson(input: { url: string; method?: "GET" | "POST"; body?: Record<string, unknown> }): Promise<JsonValue> {
    const response = await fetch(input.url, {
      method: input.method || "GET",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": adminToken.trim()
      },
      body: input.body ? JSON.stringify(input.body) : undefined
    });
    const data = (await response.json().catch(() => ({}))) as JsonValue;
    if (!response.ok) {
      const error = (data as { error?: string }).error || `Falha HTTP ${response.status}`;
      throw new Error(error);
    }
    return data;
  }

  async function run(
    setter: (next: Partial<RequestState>) => void,
    fn: () => Promise<JsonValue>
  ) {
    if (!canRun) return;
    setter({ loading: true, error: null });
    try {
      const data = await fn();
      setter({ loading: false, data, error: null });
    } catch (error) {
      setter({
        loading: false,
        error: error instanceof Error ? error.message : "Erro inesperado."
      });
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Autenticacao Admin</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={adminToken}
            onChange={(event) => setAdminToken(event.target.value)}
            placeholder="CATALOG_ADMIN_TOKEN"
            className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none ring-emerald-500 focus:ring-2 md:w-[420px]"
          />
          {!canRun ? <span className="text-xs text-amber-600">Informe o token para habilitar a operacao.</span> : null}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Visao Executiva</h2>
          <button
            type="button"
            onClick={() =>
              run(setOverview, () => requestJson({ url: "/api/catalog/admin/catalog-overview" }))
            }
            disabled={!canRun || overview.loading}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {overview.loading ? "Atualizando..." : "Atualizar overview"}
          </button>
        </div>
        {overview.error ? <p className="mt-2 text-xs text-red-600">{overview.error}</p> : null}
        {overview.data ? (
          <pre className="mt-3 max-h-[260px] overflow-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-100">
            {pretty(overview.data)}
          </pre>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Prontidao de Fases</h2>
          <button
            type="button"
            onClick={() =>
              run(setPhaseReadiness, () => requestJson({ url: "/api/catalog/admin/phase-readiness" }))
            }
            disabled={!canRun || phaseReadiness.loading}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {phaseReadiness.loading ? "Atualizando..." : "Atualizar prontidao"}
          </button>
        </div>
        {phaseReadiness.error ? <p className="mt-2 text-xs text-red-600">{phaseReadiness.error}</p> : null}
        {phaseReadiness.data ? (
          <pre className="mt-3 max-h-[260px] overflow-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-100">
            {pretty(phaseReadiness.data)}
          </pre>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Relatorio Dedupe</h2>
          <div className="flex items-center gap-2">
            <input
              value={dedupMaxGroups}
              onChange={(event) => setDedupMaxGroups(event.target.value)}
              className="w-20 rounded-lg border border-zinc-200 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                run(setDedup, () =>
                  requestJson({
                    url: `/api/catalog/admin/dedup-report?maxGroups=${encodeURIComponent(dedupMaxGroups || "30")}`
                  })
                )
              }
              disabled={!canRun || dedup.loading}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
            >
              {dedup.loading ? "Carregando..." : "Atualizar dedupe"}
            </button>
          </div>
        </div>
        {dedup.error ? <p className="mt-2 text-xs text-red-600">{dedup.error}</p> : null}
        {dedup.data ? (
          <pre className="mt-3 max-h-[260px] overflow-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-100">
            {pretty(dedup.data)}
          </pre>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-base font-semibold">Seed Catalogo</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <textarea
            value={seedTopics}
            onChange={(event) => setSeedTopics(event.target.value)}
            rows={6}
            className="w-full rounded-lg border border-zinc-200 p-2 text-xs"
          />
          <div className="space-y-2">
            <input value={seedLanguages} onChange={(event) => setSeedLanguages(event.target.value)} placeholder="languages: pt,en,es" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={seedLevels} onChange={(event) => setSeedLevels(event.target.value)} placeholder="levels: basic,medium" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={seedCategorySlug} onChange={(event) => setSeedCategorySlug(event.target.value)} placeholder="categorySlug (opcional)" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={seedMaxTopics} onChange={(event) => setSeedMaxTopics(event.target.value)} placeholder="maxTopics" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input type="checkbox" checked={seedOnlyWithoutCurrentVersion} onChange={(event) => setSeedOnlyWithoutCurrentVersion(event.target.checked)} />
              onlyWithoutCurrentVersion
            </label>
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input type="checkbox" checked={seedEnqueueOutline} onChange={(event) => setSeedEnqueueOutline(event.target.checked)} />
              enqueueOutline
            </label>
          </div>
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() =>
              run(setSeedCatalog, () =>
                requestJson({
                  url: "/api/catalog/admin/seed-catalog",
                  method: "POST",
                  body: {
                    topics: parseLineList(seedTopics),
                    languages: parseCommaList(seedLanguages),
                    levels: parseCommaList(seedLevels),
                    categorySlug: seedCategorySlug || undefined,
                    maxTopics: Number(seedMaxTopics || "120"),
                    onlyWithoutCurrentVersion: seedOnlyWithoutCurrentVersion,
                    enqueueOutline: seedEnqueueOutline
                  }
                })
              )
            }
            disabled={!canRun || seedCatalog.loading}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {seedCatalog.loading ? "Executando..." : "Executar seed"}
          </button>
        </div>
        {seedCatalog.error ? <p className="mt-2 text-xs text-red-600">{seedCatalog.error}</p> : null}
        {seedCatalog.data ? <pre className="mt-3 max-h-[240px] overflow-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-100">{pretty(seedCatalog.data)}</pre> : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-base font-semibold">Batch Outline Jobs</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-4">
          <input value={batchLimit} onChange={(event) => setBatchLimit(event.target.value)} placeholder="limit" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={batchLanguage} onChange={(event) => setBatchLanguage(event.target.value)} placeholder="language (pt|en|es)" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={batchLevel} onChange={(event) => setBatchLevel(event.target.value)} placeholder="level (basic|medium|advanced)" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <label className="flex items-center gap-2 text-xs text-zinc-700">
            <input type="checkbox" checked={batchOnlyWithoutCurrentVersion} onChange={(event) => setBatchOnlyWithoutCurrentVersion(event.target.checked)} />
            onlyWithoutCurrentVersion
          </label>
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() =>
              run(setBatchOutline, () =>
                requestJson({
                  url: "/api/catalog/admin/batch-outline-jobs",
                  method: "POST",
                  body: {
                    limit: Number(batchLimit || "200"),
                    language: batchLanguage || undefined,
                    level: batchLevel || undefined,
                    onlyWithoutCurrentVersion: batchOnlyWithoutCurrentVersion
                  }
                })
              )
            }
            disabled={!canRun || batchOutline.loading}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {batchOutline.loading ? "Executando..." : "Enfileirar outline"}
          </button>
        </div>
        {batchOutline.error ? <p className="mt-2 text-xs text-red-600">{batchOutline.error}</p> : null}
        {batchOutline.data ? <pre className="mt-3 max-h-[220px] overflow-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-100">{pretty(batchOutline.data)}</pre> : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-base font-semibold">Publicacao e Promocao</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
            <p className="text-xs font-semibold text-zinc-600">Publish variants</p>
            <select value={publishTargetStatus} onChange={(event) => setPublishTargetStatus(event.target.value as "partial" | "published")} className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs">
              <option value="partial">partial</option>
              <option value="published">published</option>
            </select>
            <input value={publishLimit} onChange={(event) => setPublishLimit(event.target.value)} placeholder="limit" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <textarea value={publishVariantIds} onChange={(event) => setPublishVariantIds(event.target.value)} rows={3} placeholder="variantIds (um por linha, opcional)" className="w-full rounded-lg border border-zinc-200 p-2 text-xs" />
            <button
              type="button"
              onClick={() =>
                run(setPublishVariants, () =>
                  requestJson({
                    url: "/api/catalog/admin/publish-variants",
                    method: "POST",
                    body: {
                      targetStatus: publishTargetStatus,
                      limit: Number(publishLimit || "200"),
                      variantIds: parseLineList(publishVariantIds)
                    }
                  })
                )
              }
              disabled={!canRun || publishVariants.loading}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
            >
              {publishVariants.loading ? "Executando..." : "Executar publish"}
            </button>
            {publishVariants.error ? <p className="text-xs text-red-600">{publishVariants.error}</p> : null}
            {publishVariants.data ? <pre className="max-h-[180px] overflow-auto rounded-lg bg-zinc-950 p-2 text-xs text-zinc-100">{pretty(publishVariants.data)}</pre> : null}
          </div>

          <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
            <p className="text-xs font-semibold text-zinc-600">Promote ready variants</p>
            <input value={promoteMinCoverage} onChange={(event) => setPromoteMinCoverage(event.target.value)} placeholder="minCoveragePercent" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={promoteLimit} onChange={(event) => setPromoteLimit(event.target.value)} placeholder="limit" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={promoteLanguage} onChange={(event) => setPromoteLanguage(event.target.value)} placeholder="language (opcional)" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={promoteLevel} onChange={(event) => setPromoteLevel(event.target.value)} placeholder="level (opcional)" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input type="checkbox" checked={promoteDryRun} onChange={(event) => setPromoteDryRun(event.target.checked)} />
              dryRun
            </label>
            <button
              type="button"
              onClick={() =>
                run(setPromoteReady, () =>
                  requestJson({
                    url: "/api/catalog/admin/promote-ready-variants",
                    method: "POST",
                    body: {
                      minCoveragePercent: Number(promoteMinCoverage || "60"),
                      limit: Number(promoteLimit || "200"),
                      language: promoteLanguage || undefined,
                      level: promoteLevel || undefined,
                      dryRun: promoteDryRun
                    }
                  })
                )
              }
              disabled={!canRun || promoteReady.loading}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
            >
              {promoteReady.loading ? "Executando..." : "Executar promote"}
            </button>
            {promoteReady.error ? <p className="text-xs text-red-600">{promoteReady.error}</p> : null}
            {promoteReady.data ? <pre className="max-h-[180px] overflow-auto rounded-lg bg-zinc-950 p-2 text-xs text-zinc-100">{pretty(promoteReady.data)}</pre> : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-base font-semibold">Recovery de Jobs Falhos</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <input value={requeueStage} onChange={(event) => setRequeueStage(event.target.value)} placeholder="stage (opcional)" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={requeueTargetType} onChange={(event) => setRequeueTargetType(event.target.value)} placeholder="targetType (opcional)" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={requeueErrorLike} onChange={(event) => setRequeueErrorLike(event.target.value)} placeholder="onlyErrorLike (opcional)" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={requeueLimit} onChange={(event) => setRequeueLimit(event.target.value)} placeholder="limit" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={requeueSinceHours} onChange={(event) => setRequeueSinceHours(event.target.value)} placeholder="sinceHours" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input type="checkbox" checked={requeueIncludeCanceled} onChange={(event) => setRequeueIncludeCanceled(event.target.checked)} />
              includeCanceled
            </label>
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input type="checkbox" checked={requeueResetAttempts} onChange={(event) => setRequeueResetAttempts(event.target.checked)} />
              resetAttempts
            </label>
          </div>
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() =>
              run(setRequeueFailedJobs, () =>
                requestJson({
                  url: "/api/catalog/admin/requeue-failed-jobs",
                  method: "POST",
                  body: {
                    stage: requeueStage || undefined,
                    targetType: requeueTargetType || undefined,
                    onlyErrorLike: requeueErrorLike || undefined,
                    limit: Number(requeueLimit || "200"),
                    sinceHours: Number(requeueSinceHours || "168"),
                    includeCanceled: requeueIncludeCanceled,
                    resetAttempts: requeueResetAttempts
                  }
                })
              )
            }
            disabled={!canRun || requeueFailedJobs.loading}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {requeueFailedJobs.loading ? "Executando..." : "Requeue failed jobs"}
          </button>
        </div>
        {requeueFailedJobs.error ? <p className="mt-2 text-xs text-red-600">{requeueFailedJobs.error}</p> : null}
        {requeueFailedJobs.data ? (
          <pre className="mt-3 max-h-[220px] overflow-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-100">
            {pretty(requeueFailedJobs.data)}
          </pre>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-base font-semibold">Recovery de Jobs Travados (running)</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-4">
          <input value={stuckStage} onChange={(event) => setStuckStage(event.target.value)} placeholder="stage (opcional)" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={stuckTargetType} onChange={(event) => setStuckTargetType(event.target.value)} placeholder="targetType (opcional)" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={stuckLockTimeoutMinutes} onChange={(event) => setStuckLockTimeoutMinutes(event.target.value)} placeholder="lockTimeoutMinutes" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
          <input value={stuckLimit} onChange={(event) => setStuckLimit(event.target.value)} placeholder="limit" className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() =>
              run(setRequeueStuckJobs, () =>
                requestJson({
                  url: "/api/catalog/admin/requeue-stuck-jobs",
                  method: "POST",
                  body: {
                    stage: stuckStage || undefined,
                    targetType: stuckTargetType || undefined,
                    lockTimeoutMinutes: Number(stuckLockTimeoutMinutes || "30"),
                    limit: Number(stuckLimit || "200")
                  }
                })
              )
            }
            disabled={!canRun || requeueStuckJobs.loading}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {requeueStuckJobs.loading ? "Executando..." : "Requeue stuck jobs"}
          </button>
        </div>
        {requeueStuckJobs.error ? <p className="mt-2 text-xs text-red-600">{requeueStuckJobs.error}</p> : null}
        {requeueStuckJobs.data ? (
          <pre className="mt-3 max-h-[220px] overflow-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-100">
            {pretty(requeueStuckJobs.data)}
          </pre>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-base font-semibold">QA Sample e Lazy Stats</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
            <p className="text-xs font-semibold text-zinc-600">QA Sample</p>
            <input value={qaSampleSize} onChange={(event) => setQaSampleSize(event.target.value)} placeholder="sampleSize" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={qaSeed} onChange={(event) => setQaSeed(event.target.value)} placeholder="seed (opcional)" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <select value={qaStatus} onChange={(event) => setQaStatus(event.target.value as "partial" | "published")} className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs">
              <option value="partial">partial</option>
              <option value="published">published</option>
            </select>
            <input value={qaLanguage} onChange={(event) => setQaLanguage(event.target.value)} placeholder="language (opcional)" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <input value={qaLevel} onChange={(event) => setQaLevel(event.target.value)} placeholder="level (opcional)" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <button
              type="button"
              onClick={() =>
                run(setQaSample, () =>
                  requestJson({
                    url: `/api/catalog/admin/qa-sample?sampleSize=${encodeURIComponent(
                      qaSampleSize || "30"
                    )}&seed=${encodeURIComponent(qaSeed || "")}&status=${encodeURIComponent(
                      qaStatus
                    )}&language=${encodeURIComponent(qaLanguage || "")}&level=${encodeURIComponent(qaLevel || "")}`
                  })
                )
              }
              disabled={!canRun || qaSample.loading}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
            >
              {qaSample.loading ? "Carregando..." : "Gerar amostra QA"}
            </button>
            {qaSample.error ? <p className="text-xs text-red-600">{qaSample.error}</p> : null}
            {qaSample.data ? <pre className="max-h-[180px] overflow-auto rounded-lg bg-zinc-950 p-2 text-xs text-zinc-100">{pretty(qaSample.data)}</pre> : null}
          </div>

          <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
            <p className="text-xs font-semibold text-zinc-600">Lazy Stats</p>
            <input value={lazyHours} onChange={(event) => setLazyHours(event.target.value)} placeholder="hours" className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-xs" />
            <button
              type="button"
              onClick={() =>
                run(setLazyStats, () =>
                  requestJson({
                    url: `/api/catalog/ops/lazy-stats?hours=${encodeURIComponent(lazyHours || "24")}`
                  })
                )
              }
              disabled={lazyStats.loading}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
            >
              {lazyStats.loading ? "Carregando..." : "Atualizar lazy stats"}
            </button>
            {lazyStats.error ? <p className="text-xs text-red-600">{lazyStats.error}</p> : null}
            {lazyStats.data ? <pre className="max-h-[180px] overflow-auto rounded-lg bg-zinc-950 p-2 text-xs text-zinc-100">{pretty(lazyStats.data)}</pre> : null}
          </div>
        </div>
      </section>
    </div>
  );
}
