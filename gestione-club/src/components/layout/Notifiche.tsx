// Campanella delle comunicazioni (prima dentro Topbar).

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Megaphone, User, Users } from "lucide-react";

import { useToast } from "@/components/ui/Toast";
import {
  useComunicazioniBell,
  type ComunicazioneBell,
} from "@/hooks/use-comunicazioni-bell";
import type { ComunicazioneScope } from "@/lib/comunicazioni/destinatari";
import { cn } from "@/lib/utils";

// Colori fissi per l'ambito; "tutti" usa il colore del club.
const SCOPE_COLOR: Record<ComunicazioneScope, string> = {
  tutti: "var(--club)",
  gruppo: "#f59e0b",
  personale: "#a855f7",
};

function formatOraNotifica(createdAt: string) {
  const data = new Date(createdAt);
  const diffMin = Math.round((Date.now() - data.getTime()) / 60000);
  if (diffMin < 1) return "Adesso";
  if (diffMin < 60) return `${diffMin} min fa`;
  const diffOre = Math.round(diffMin / 60);
  if (diffOre < 24) return `${diffOre} ${diffOre === 1 ? "ora" : "ore"} fa`;
  const diffGiorni = Math.round(diffOre / 24);
  if (diffGiorni < 7) return `${diffGiorni} ${diffGiorni === 1 ? "giorno" : "giorni"} fa`;
  return data.toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}

export function Notifiche() {
  const router = useRouter();
  const { showToast } = useToast();
  const [aperto, setAperto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const onNuova = useCallback(
    (comunicazione: ComunicazioneBell, scope: ComunicazioneScope) => {
      showToast({
        type: "info",
        title: comunicazione.titolo || "Nuova comunicazione",
        message: comunicazione.descrizione || "Hai ricevuto una nuova comunicazione.",
        durationMs: 8000,
        icon: scope === "tutti" ? Megaphone : scope === "gruppo" ? Users : User,
        accentColor: SCOPE_COLOR[scope],
        onClick: () => router.push(`/comunicazioni/${comunicazione.id}`),
      });
    },
    [router, showToast]
  );

  const { comunicazioni, lettureIds, nonLette, segnaComeLetta, segnaTutteComeLette } =
    useComunicazioniBell(onNuova);

  useEffect(() => {
    if (!aperto) return;
    function fuori(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAperto(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setAperto(false);
    }
    document.addEventListener("mousedown", fuori);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuori);
      document.removeEventListener("keydown", esc);
    };
  }, [aperto]);

  function apri(comunicazione: ComunicazioneBell) {
    if (!lettureIds.has(comunicazione.id)) void segnaComeLetta(comunicazione.id);
    setAperto(false);
    router.push(`/comunicazioni/${comunicazione.id}`);
  }

  const etichetta = nonLette > 0 ? `Notifiche, ${nonLette} non lette` : "Notifiche";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAperto((v) => !v)}
        aria-label={etichetta}
        aria-expanded={aperto}
        title="Notifiche"
        className="tap relative flex items-center justify-center rounded-xl border border-line bg-card text-ink transition hover:bg-raised"
      >
        <Bell size={20} aria-hidden />
        {nonLette > 0 && (
          <span
            className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-club px-1 text-xs font-bold text-on-club"
            aria-hidden="true"
          >
            {nonLette > 9 ? "9+" : nonLette}
          </span>
        )}
      </button>

      {aperto && (
        <div className="fixed inset-x-3 top-20 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-card shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
            <p className="text-sm font-bold text-ink">Notifiche</p>
            {nonLette > 0 && (
              <button
                type="button"
                onClick={() => void segnaTutteComeLette()}
                className="min-h-11 text-sm font-medium text-muted hover:text-ink"
              >
                Segna tutte come lette
              </button>
            )}
          </div>

          {comunicazioni.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Nessuna comunicazione.</p>
          ) : (
            <ul className="p-2">
              {comunicazioni.map((c) => {
                const letta = lettureIds.has(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => apri(c)}
                      className="flex w-full items-start gap-2 rounded-xl px-3 py-3 text-left transition hover:bg-raised"
                    >
                      <span
                        className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", letta ? "bg-transparent" : "bg-club")}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-sm", letta ? "font-medium text-muted" : "font-bold text-ink")}>
                          {!letta && <span className="sr-only">Non letta: </span>}
                          {c.titolo}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{c.descrizione}</span>
                        <span className="mt-1 block text-xs text-muted">{formatOraNotifica(c.created_at)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
