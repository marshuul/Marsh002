import type { InputHTMLAttributes, ReactNode } from "react";

/** The same field as everywhere else in the app. The focus outline comes from index.css. */
export const inputClassName =
  "w-full h-[40px] px-[12px] rounded-[14px] bg-[var(--hover)] border border-[var(--focus)] text-[16px] font-[500] text-[var(--black)] placeholder:text-[var(--gray)]";
export const buttonClassName =
  "outline-none shrink-0 h-[40px] px-[14px] rounded-[14px] bg-[var(--hover)] border border-[var(--focus)] text-[16px] font-[600] text-[var(--black)] hover:bg-[var(--secondary-hover)] transition-colors disabled:opacity-40 disabled:pointer-events-none";

/** A settings block. With a `value` the title is a small label above it, otherwise it is the heading. */
export function Card({
  title,
  value,
  hint,
  hintClassName = "",
  children,
}: {
  title: string;
  value?: ReactNode;
  hint?: ReactNode;
  hintClassName?: string;
  children?: ReactNode;
}) {
  return (
    <div className="w-full flex flex-col bg-[var(--solid)] border border-[var(--border)] rounded-[24px] p-[14px]">
      {value === undefined ? (
        <h3 className="text-[16px] font-[500] leading-[20px] text-[var(--black)]">{title}</h3>
      ) : (
        <>
          <p className="text-[12px] font-[500] text-[var(--gray)]">{title}</p>
          <p className="text-[16px] font-[500] text-[var(--black)]">{value}</p>
        </>
      )}
      {hint !== undefined && (
        <p className={`text-[14px] font-[500] leading-[20px] text-[var(--text)] ${hintClassName}`}>
          {hint}
        </p>
      )}
      {children && <div className="mt-[12px] flex flex-col gap-[10px]">{children}</div>}
    </div>
  );
}

/** A field with its label. Required fields get a star. */
export function LabeledInput({
  label,
  required = false,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-[4px] flex-1 min-w-0 text-[14px] font-[500] text-[var(--text)]">
      <span>
        {label}
        {required && (
          <span aria-hidden="true" className="ml-[3px] text-[var(--color)]">
            *
          </span>
        )}
      </span>
      <input {...props} aria-required={required || undefined} className={inputClassName} />
    </label>
  );
}
