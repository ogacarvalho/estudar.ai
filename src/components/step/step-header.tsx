export type StepHeaderProps = {
  title: string;
  description: string;
  className?: string;
};

export function StepHeader({ title, description, className = "" }: StepHeaderProps) {
  return (
    <header
      className={`rounded-2xl border border-zinc-200 bg-white p-5 transition-colors duration-200 hover:border-zinc-300 hover:bg-zinc-50 ${className}`}
    >
      <p className="text-xs uppercase tracking-wide text-muted">Etapa</p>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{description}</p>
    </header>
  );
}
