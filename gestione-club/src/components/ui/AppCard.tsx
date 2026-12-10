import { cn } from "@/lib/utils";

interface AppCardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  headerAction?: React.ReactNode;
  noPadding?: boolean;
}

export function AppCard({
  children,
  className,
  title,
  headerAction,
  noPadding = false,
}: AppCardProps) {
  return (
    <section
      className={cn("min-w-0 rounded-2xl border border-line bg-card", className)}
    >
      {(title || headerAction) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          {title && (
            <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
          )}
          {headerAction && (
            <div className="flex items-center gap-2">{headerAction}</div>
          )}
        </div>
      )}
      <div className={cn(!noPadding && "p-4 sm:p-5")}>{children}</div>
    </section>
  );
}
