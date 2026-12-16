import type { ReactNode } from "react";

interface SettingsPageLayoutProps {
  children: ReactNode;
  title?: ReactNode;
  actions?: ReactNode;
  className?: string;
  headerClassName?: string;
  withTopPadding?: boolean;
}

const titleClassName =
  "text-[50px] font-[500] text-[var(--primary)] leading-[50px] @max-[510px]:text-[40px] @max-[510px]:leading-[40px]";

export default function SettingsPageLayout({
  children,
  title,
  actions,
  className = "",
  headerClassName = "",
  withTopPadding = true,
}: SettingsPageLayoutProps) {
  return (
    <div className={`page w-full flex flex-col ${withTopPadding ? "pt-2" : "pt-0"} ${className}`}>
      {title && (
        <div
          className={`mb-[20px] ${actions ? "flex items-center justify-between gap-[20px]" : ""} ${headerClassName}`}
        >
          <h2 className={titleClassName}>{title}</h2>
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}
