"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ScopeSelector } from "@/components/scope-selector";
import { DEFAULT_AI_PROVIDER } from "@/lib/ai/config";
import type { CourseScope } from "@/lib/types/course";

const COURSE_PLAN_MODEL = "gpt-5";

export function NewCourseInput() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [scope, setScope] = useState<CourseScope>("medium");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          scope,
          ai: {
            provider: DEFAULT_AI_PROVIDER,
            model: COURSE_PLAN_MODEL
          }
        })
      });

      const data = (await response.json()) as { course?: { id: string }; error?: string };

      if (!response.ok || !data.course) {
        throw new Error(data.error || "Nao foi possivel gerar o curso.");
      }

      router.push(`/course/${data.course.id}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <div>
        <label htmlFor="prompt" className="mb-2 block text-sm font-medium text-zinc-700">
          Objetivo
        </label>
        <textarea
          id="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={6}
          placeholder="Ex: Quero evoluir de pleno para senior em .NET"
          className="w-full rounded-2xl border border-zinc-200 bg-white p-4 text-sm outline-none ring-accent placeholder:text-zinc-400 focus:ring-2"
          required
          minLength={4}
        />
      </div>

      <ScopeSelector value={scope} onChange={setScope} />

      <div className="space-y-2">
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-ink px-5 py-3 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Gerando curso..." : "Gerar curso"}
        </button>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </div>
    </form>
  );
}
