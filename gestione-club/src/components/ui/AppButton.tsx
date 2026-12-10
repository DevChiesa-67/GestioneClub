import type { ButtonHTMLAttributes } from "react";

import { buttonClass } from "./Button";

type AppButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
};

/** Compatibilità: usa Button del design system. */
export function AppButton({
  children,
  className = "",
  variant = "primary",
  type = "button",
  ...props
}: AppButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, "md", className)} {...props}>
      {children}
    </button>
  );
}
