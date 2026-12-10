import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type StatCardProps = {
  title: string;
  value: string | number;
  description?: ReactNode;
  icon?: ReactNode;
  className?: string;
};

/** Indicatore KPI: etichetta, numero grande (Barlow Condensed), nota. */
export function StatCard({ title, value, description, icon, className }: StatCardProps) {
  return (
    <div className={cn("min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{title}</p>
        {icon && <span className="text-muted" aria-hidden="true">{icon}</span>}
      </div>
      <p className="tabular mt-1 font-display text-4xl font-semibold leading-none text-ink">
        {value}
      </p>
      {description && <p className="mt-2 text-sm text-muted">{description}</p>}
    </div>
  );
}
