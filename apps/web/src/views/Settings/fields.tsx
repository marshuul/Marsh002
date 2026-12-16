import type { InputHTMLAttributes, ReactNode } from "react";

/** The same field as everywhere else in the app. The focus outline comes from index.css. */
export const inputClassName =
  "w-full h-[40px] px-[12px] rounded-[14px] bg-[var(--hover)] border border-[var(--focus)] text-[16px] font-[500] text-[var(--black)] placeholder:text-[var(--gray)]";
export const buttonClassName =
  "outline-none shrink-0 h-[40px] px-[14px] rounded-[14px] bg-[var(--hover)] border border-[var(--focus)] text-[16px] font-[600] text-[var(--black)] hover:bg-[var(--secondary-hover)] transition-colors disabled:opacity-40 disabled:pointer-events-none";

export function Card({
  title,
  value,
  hint,
  children,
}: {
  title: string;
  value?: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="w-full flex flex-col bg-[var(--solid)] border border-[var(--border)] rounded-[24px] p-[14px]">
      <p className="text-[12px] font-[500] text-[var(--gray)]">{title}</p>
      {value !== undefined && <p className="text-[16px] font-[500] text-[var(--black)]">{value}</p>}
      {hint !== undefined && (
        <p className="text-[13px] leading-[1.5] text-[var(--gray)] mt-[4px]">{hint}</p>
      )}
      {children && <div className="mt-[12px] flex flex-col gap-[10px]">{children}</div>}
    </div>
  );
}

export function LabeledInput({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-[4px] flex-1 min-w-0 text-[12px] font-[500] text-[var(--gray)]">
      {label}
      <input {...props} className={inputClassName} />
    </label>
  );
}
