import Link from "next/link";

type StepItem = {
  id: string;
  title: string;
  order: number;
  isCompleted: boolean;
  lessonNodes: Array<{
    id: string;
    content: { id: string; contentJson: unknown | null } | null;
  }>;
};

type PhaseItem = {
  id: string;
  title: string;
  description: string;
  objective: string;
  order: number;
  isUnlocked: boolean;
  steps: StepItem[];
};

type Props = {
  courseId: string;
  phases: PhaseItem[];
};

export function PhaseList({ courseId, phases }: Props) {
  return (
    <div className="space-y-4">
      {phases.map((phase) => (
        <section key={phase.id} className="rounded-2xl border border-zinc-200 bg-white p-5">
          <header className="mb-4 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Fase {phase.order}</p>
              <h2 className="text-lg font-semibold">{phase.title}</h2>
              <p className="mt-1 text-sm text-muted">{phase.description}</p>
              <p className="mt-2 text-xs text-zinc-700">Objetivo: {phase.objective}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                phase.isUnlocked ? "bg-teal-50 text-teal-800" : "bg-zinc-100 text-zinc-500"
              }`}
            >
              {phase.isUnlocked ? "Liberada" : "Bloqueada"}
            </span>
          </header>

          <ul className="space-y-2">
            {phase.steps.map((step) => {
              const disabled = !phase.isUnlocked;
              return (
                <li
                  key={step.id}
                  className={`flex items-center justify-between rounded-xl border p-3 ${
                    disabled ? "border-zinc-200 bg-zinc-50" : "border-zinc-200 bg-white"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium">
                      {phase.order}.{step.order} {step.title}
                    </p>
                    <p className="text-xs text-muted">
                      {step.isCompleted
                        ? "Concluida"
                        : step.lessonNodes.length > 0 &&
                            step.lessonNodes.every((node) => Boolean(node.content?.contentJson))
                          ? "Subetapas com conteudo completo"
                          : step.lessonNodes.some((node) => Boolean(node.content?.contentJson))
                            ? "Conteudo parcial por subetapas"
                            : "Conteudo pendente"}
                    </p>
                  </div>
                  {disabled ? (
                    <span className="text-xs text-zinc-500">Conclua fase anterior</span>
                  ) : (
                    <Link
                      href={`/course/${courseId}/step/${step.id}`}
                      className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:border-zinc-300"
                    >
                      Abrir etapa
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
