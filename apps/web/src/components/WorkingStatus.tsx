/** Shown while waiting for the first token of a reply. */
export function WorkingStatus({ name }: { name: string }) {
  return (
    <div
      role="status"
      aria-label={`${name} is working`}
      className="flex items-center gap-1.5 py-2 text-[14px] text-[var(--gray)]"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 rounded-full bg-[var(--gray)]"
          style={{
            animation: "dot-pulse 1.2s ease-in-out infinite",
            animationDelay: `${i * 160}ms`,
          }}
        />
      ))}
    </div>
  );
}
