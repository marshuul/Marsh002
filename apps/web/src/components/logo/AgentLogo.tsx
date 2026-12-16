/** The default mark: a ring in the accent color. */
export function AgentLogo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <circle cx="32" cy="32" r="21" fill="none" stroke="var(--color)" strokeWidth="9" />
    </svg>
  );
}
