// Stati sempre con testo + simbolo, mai solo colore. Colori dedicati,
// indipendenti dal colore del club.

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type TonoStato = "ok" | "warn" | "danger" | "info" | "neutral";

const TONI: Record<TonoStato, string> = {
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  danger: "bg-danger-bg text-danger",
  info: "bg-info-bg text-info",
  neutral: "bg-raised text-muted",
};

const SIMBOLI: Record<TonoStato, string> = {
  ok: "●",
  warn: "▲",
  danger: "✕",
  info: "◆",
  neutral: "○",
};

type BadgeProps = {
  tono?: TonoStato;
  children: ReactNode;
  /** Simbolo personalizzato; di default dipende dal tono. */
  simbolo?: string;
  className?: string;
};

export function Badge({ tono = "neutral", children, simbolo, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
        TONI[tono],
        className
      )}
    >
      <span aria-hidden="true">{simbolo ?? SIMBOLI[tono]}</span>
      {children}
    </span>
  );
}

/* Stati giocatore standard */
export type StatoGiocatore = "disponibile" | "carico_alto" | "infortunato" | "da_valutare";

const STATI_GIOCATORE: Record<StatoGiocatore, { tono: TonoStato; label: string }> = {
  disponibile: { tono: "ok", label: "Disponibile" },
  carico_alto: { tono: "warn", label: "Carico alto" },
  infortunato: { tono: "danger", label: "Infortunato" },
  da_valutare: { tono: "neutral", label: "Da valutare" },
};

export function StatoGiocatoreBadge({ stato }: { stato: StatoGiocatore }) {
  const s = STATI_GIOCATORE[stato];
  return <Badge tono={s.tono}>{s.label}</Badge>;
}
