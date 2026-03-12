export function LessonChecklist({ checklist }: { checklist: string[] }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5">
      <h3 className="text-lg font-semibold">Checklist final</h3>
      <ul className="mt-3 space-y-2 text-sm text-zinc-700">
        {checklist.map((item, index) => (
          <li key={`${index}-${item}`} className="flex items-start gap-2">
            <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-xs font-semibold text-teal-700">
              ✓
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
