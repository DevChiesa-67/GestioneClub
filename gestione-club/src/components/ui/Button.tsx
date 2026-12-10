// Pulsanti del design system. Altezza minima 44 px, elementi <button>/<a>
// veri. La variante "primary" usa il colore del club con --on-club per il
// testo (leggibile anche su colori chiari come il giallo).

import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "md" | "lg";

const BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition disabled:cursor-not-allowed disabled:opacity-60";

const VARIANTI: Record<ButtonVariant, string> = {
  primary: "bg-club text-on-club hover:brightness-95 active:brightness-90",
  secondary: "border border-line-strong bg-card text-ink hover:bg-raised",
  ghost: "text-ink hover:bg-raised",
  danger: "border border-danger/40 bg-danger-bg text-danger hover:brightness-95",
};

const TAGLIE: Record<ButtonSize, string> = {
  md: "text-sm",
  lg: "min-h-13 px-5 text-base",
};

export function buttonClass(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  className?: string
) {
  return cn(BASE, VARIANTI[variant], TAGLIE[size], className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
};

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} {...props}>
      {icon}
      {children}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
};

export function ButtonLink({
  variant = "secondary",
  size = "md",
  icon,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={buttonClass(variant, size, className)} {...props}>
      {icon}
      {children}
    </Link>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Obbligatorio: il pulsante ha solo un'icona. */
  "aria-label": string;
  variant?: ButtonVariant;
};

export function IconButton({
  variant = "ghost",
  className,
  children,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      title={props["aria-label"]}
      className={cn(BASE, VARIANTI[variant], "w-11 px-0", className)}
      {...props}
    >
      {children}
    </button>
  );
}
