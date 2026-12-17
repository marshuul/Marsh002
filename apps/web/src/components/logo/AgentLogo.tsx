import { useAuth } from "../../contexts/AuthContext";

/** The assistant's mark: the person's own logo, or a ring in the accent color. */
export function AgentLogo({ className = "" }: { className?: string }) {
  const { logo } = useAuth().settings.assistant;
  if (logo)
    return (
      <img
        src={logo}
        alt=""
        draggable={false}
        className={`${className} rounded-[24%] object-cover`}
      />
    );
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <circle cx="32" cy="32" r="21" fill="none" stroke="var(--color)" strokeWidth="9" />
    </svg>
  );
}
