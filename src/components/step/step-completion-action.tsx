export type StepCompletionActionProps = {
  className?: string;
  disabled: boolean;
  label: string;
  onComplete: () => void;
};

export function StepCompletionAction({
  className = "",
  disabled,
  label,
  onComplete
}: StepCompletionActionProps) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <button
        type="button"
        onClick={onComplete}
        disabled={disabled}
        className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {label}
      </button>
    </div>
  );
}
