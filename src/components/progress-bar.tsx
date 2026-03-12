type Props = {
  completed: number;
  total: number;
  percent: number;
};

export function ProgressBar({ completed, total, percent }: Props) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium">Progresso do curso</span>
        <span className="text-muted">
          {completed}/{total} etapas ({percent}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
