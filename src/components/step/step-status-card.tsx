export type StepStatusCardProps = {
  message: string;
  className?: string;
};

export function StepStatusCard({ message, className = "" }: StepStatusCardProps) {
  return (
    <div
      className={`rounded-2xl border border-zinc-200 bg-zinc-50 p-5 text-sm text-zinc-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] ${className}`}
    >
      {message}
    </div>
  );
}
