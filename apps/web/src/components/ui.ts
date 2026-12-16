/** Shared class strings so inputs and buttons look the same everywhere. */
export const inputClass =
  "w-full rounded-[12px] border border-[var(--border)] bg-[var(--hover)] px-3 py-2 text-[15px] font-medium text-[var(--primary)] placeholder:text-[var(--gray)] focus:border-[var(--secondary-focus)]";

export const primaryButton =
  "flex h-[32px] items-center justify-center rounded-[12px] bg-[var(--color)] px-3 text-[16px] font-semibold text-[var(--white)] transition-opacity hover:opacity-90 disabled:opacity-40";

export const secondaryButton =
  "flex h-[32px] items-center justify-center rounded-[12px] bg-[var(--secondary-hover)] px-3 text-[16px] font-semibold text-[var(--black)] transition-colors hover:bg-[var(--secondary-focus)]";

/** Message action button (copy, regenerate, version arrows). */
export const actionButton =
  "flex size-[30px] shrink-0 items-center justify-center rounded-[9px] text-[var(--gray)] transition-colors duration-150 hover:bg-[var(--border)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

/** Smaller action button used under the user's own bubble. */
export const miniButton =
  "flex size-[26px] shrink-0 items-center justify-center rounded-[7px] text-[var(--gray)] transition-all duration-200 hover:bg-[var(--secondary-focus)] hover:text-[var(--black)] disabled:opacity-40";

export const iconButton =
  "flex size-[26px] shrink-0 items-center justify-center rounded-[7px] text-[var(--gray)] transition-colors hover:bg-[var(--secondary-focus)] hover:text-[var(--black)] disabled:opacity-40";
