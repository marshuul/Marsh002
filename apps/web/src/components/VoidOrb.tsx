interface Props {
  size?: number;
  /** Speeds up the drift while the assistant is working. */
  active?: boolean;
  label?: string;
}

/** The assistant's mark: a slowly morphing orb tinted with the accent color. */
export function VoidOrb({ size = 44, active = false, label }: Props) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <div {...a11y} className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className="absolute inset-0 opacity-30 blur-md"
        style={{ background: "var(--color)", borderRadius: "50%" }}
      />
      <div
        className="absolute inset-[8%]"
        style={{
          background:
            "radial-gradient(circle at 30% 28%, color-mix(in srgb, var(--color) 55%, white), var(--color) 55%, color-mix(in srgb, var(--color) 55%, black))",
          animation: `orb-drift ${active ? 4 : 11}s ease-in-out infinite`,
        }}
      />
    </div>
  );
}
