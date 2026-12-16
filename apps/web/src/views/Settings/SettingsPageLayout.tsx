import { type ReactNode, useContext } from "react";
import { CompactSettingsContext } from "../../contexts/SettingsContext";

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
  // Small screens already show the title next to the back button.
  const compact = useContext(CompactSettingsContext);
  return (
    <div
      className={`page w-full flex flex-col ${withTopPadding && !compact ? "pt-2" : "pt-0"} ${compact ? "!animate-none" : ""} ${className}`}
    >
      {title && (!compact || actions) && (
        <div
          className={`mb-[20px] ${actions ? "flex items-center justify-between gap-[20px]" : ""} ${headerClassName}`}
        >
          {!compact && <h2 className={titleClassName}>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}
