/** A block's small label, with a short explanation after a divider. */
export default function BlockLabel({ label, hint }: { label: string; hint: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-[8px] text-[12px] font-[500] text-[var(--gray)]">
      <span className="whitespace-nowrap">{label}</span>
      <span aria-hidden="true" className="w-px h-[10px] bg-[var(--shot)]" />
      <span>{hint}</span>
    </p>
  );
}
