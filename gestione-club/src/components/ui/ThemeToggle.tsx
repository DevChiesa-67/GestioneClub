"use client";

import { Moon, Sun } from "lucide-react";

import { useTema } from "@/lib/preferenze-ui";
import { cn } from "@/lib/utils";

/** Interruttore tema chiaro/scuro; la scelta resta salvata nel browser. */
export function ThemeToggle({
  compatto = false,
  className,
}: {
  compatto?: boolean;
  className?: string;
}) {
  const [tema, setTema] = useTema();
  const scuro = tema === "dark";
  const etichetta = scuro ? "Passa al tema chiaro" : "Passa al tema scuro";

  return (
    <button
      type="button"
      onClick={() => setTema(scuro ? "light" : "dark")}
      aria-label={etichetta}
      title={etichetta}
      className={cn(
        "inline-flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium text-muted transition hover:bg-raised hover:text-ink",
        compatto ? "w-11 justify-center" : "w-full px-3",
        className
      )}
    >
      {scuro ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
      {!compatto && <span>{scuro ? "Tema chiaro" : "Tema scuro"}</span>}
    </button>
  );
}
