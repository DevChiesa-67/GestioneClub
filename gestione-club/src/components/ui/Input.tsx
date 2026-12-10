import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const campoClass =
  "min-h-11 w-full rounded-xl border border-line-strong bg-card px-3 text-base text-ink placeholder:text-muted outline-none transition focus:border-club focus:ring-2 focus:ring-club/25";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(campoClass, className)} {...props} />;
  }
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    return (
      <select ref={ref} className={cn(campoClass, "pr-8", className)} {...props}>
        {children}
      </select>
    );
  }
);

export function Campo({
  label,
  children,
  aiuto,
}: {
  label: string;
  children: React.ReactNode;
  aiuto?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {aiuto && <span className="mt-1 block text-xs text-muted">{aiuto}</span>}
    </label>
  );
}
