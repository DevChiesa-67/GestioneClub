// Appello da telefono (vista mobile di "Registra presenze").
//
// Pensato per una mano sola: conteggi in alto, per ogni giocatore due
// pulsanti grandi "Presente" / "Assente", "Segna tutti presenti" e
// "Salva appello" fissi in basso, a portata di pollice. Le scelte restano
// in bozza finché non si salva.

"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, X } from "lucide-react";

import type { StatoPresenza } from "./RegistraPresenzeModal";
import { cn } from "@/lib/utils";

type Giocatore = { id: string; nome: string; cognome: string };

type Props = {
  titoloSeduta: string;
  data: string;
  dateDisponibili: string[];
  onCambiaData: (data: string) => void;
  formattaData: (data: string) => string;
  giocatori: Giocatore[];
  /** Stato salvato per ogni giocatore (undefined = da segnare). */
  statoSalvato: (giocatoreId: string) => StatoPresenza | undefined;
  etichettaStato: (stato: StatoPresenza) => string;
  modificabile: boolean;
  /** Salva i cambiamenti; null = togli la presenza registrata. */
  onSalva: (modifiche: { giocatoreId: string; stato: StatoPresenza | null }[]) => Promise<void>;
  onChiudi: () => void;
};

const PRESENTI: StatoPresenza[] = ["P", "PM", "PP"];
const ASSENTI: StatoPresenza[] = ["AG", "AI", "I"];

export function AppelloMobile({
  titoloSeduta,
  data,
  dateDisponibili,
  onCambiaData,
  formattaData,
  giocatori,
  statoSalvato,
  etichettaStato,
  modificabile,
  onSalva,
  onChiudi,
}: Props) {
  // Bozza: solo i giocatori toccati; gli altri seguono lo stato salvato.
  const [bozza, setBozza] = useState<Record<string, StatoPresenza | null>>({});
  const [salvando, setSalvando] = useState(false);
  const [esito, setEsito] = useState<string | null>(null);

  // Cambiando giornata la bozza riparte da zero.
  const [dataBozza, setDataBozza] = useState(data);
  if (dataBozza !== data) {
    setDataBozza(data);
    setBozza({});
    setEsito(null);
  }

  const statoCorrente = (id: string): StatoPresenza | undefined =>
    id in bozza ? bozza[id] ?? undefined : statoSalvato(id);

  const conteggi = useMemo(() => {
    let presenti = 0;
    let assenti = 0;
    for (const g of giocatori) {
      const s = g.id in bozza ? bozza[g.id] : statoSalvato(g.id);
      if (s && PRESENTI.includes(s)) presenti += 1;
      else if (s && ASSENTI.includes(s)) assenti += 1;
    }
    return { presenti, assenti, daSegnare: giocatori.length - presenti - assenti };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giocatori, bozza, statoSalvato]);

  const modifiche = Object.entries(bozza)
    .filter(([id, s]) => (s ?? undefined) !== statoSalvato(id))
    .map(([giocatoreId, stato]) => ({ giocatoreId, stato }));

  function imposta(id: string, stato: StatoPresenza | null) {
    setEsito(null);
    setBozza((b) => ({ ...b, [id]: stato }));
  }

  function tuttiPresenti() {
    setEsito(null);
    setBozza((b) => {
      const nuova = { ...b };
      for (const g of giocatori) {
        const s = g.id in b ? b[g.id] : statoSalvato(g.id);
        if (!s) nuova[g.id] = "P";
      }
      return nuova;
    });
  }

  async function salva() {
    if (modifiche.length === 0) return;
    setSalvando(true);
    try {
      await onSalva(modifiche);
      setBozza({});
      setEsito(`Appello salvato: ${modifiche.length} ${modifiche.length === 1 ? "modifica" : "modifiche"}.`);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex h-dvh flex-col bg-app text-ink">
      {/* Intestazione con seduta e conteggi */}
      <header className="shrink-0 border-b border-line bg-card px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onChiudi}
            aria-label="Chiudi appello"
            className="tap flex items-center justify-center rounded-xl text-ink hover:bg-raised"
          >
            <ChevronLeft size={24} aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-2xl font-semibold leading-tight">Appello</h2>
            <p className="truncate text-sm text-muted">
              {titoloSeduta} · {data ? formattaData(data) : "nessuna data"}
            </p>
          </div>
        </div>

        {dateDisponibili.length > 1 && (
          <label className="mt-2 block">
            <span className="sr-only">Giornata</span>
            <select
              value={data}
              onChange={(e) => onCambiaData(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-line-strong bg-card px-3 text-base text-ink"
            >
              {dateDisponibili.slice(0, 20).map((d) => (
                <option key={d} value={d}>
                  {formattaData(d)}
                </option>
              ))}
            </select>
          </label>
        )}

        <dl className="mt-3 grid grid-cols-3 gap-2 text-center" aria-live="polite">
          <div className="rounded-xl bg-ok-bg py-1.5">
            <dt className="text-xs font-semibold text-ok">● Presenti</dt>
            <dd className="tabular font-display text-2xl font-semibold text-ok">{conteggi.presenti}</dd>
          </div>
          <div className="rounded-xl bg-danger-bg py-1.5">
            <dt className="text-xs font-semibold text-danger">✕ Assenti</dt>
            <dd className="tabular font-display text-2xl font-semibold text-danger">{conteggi.assenti}</dd>
          </div>
          <div className="rounded-xl bg-raised py-1.5">
            <dt className="text-xs font-semibold text-muted">○ Da segnare</dt>
            <dd className="tabular font-display text-2xl font-semibold text-ink">{conteggi.daSegnare}</dd>
          </div>
        </dl>
      </header>

      {/* Elenco */}
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3 pb-40">
        {giocatori.map((g) => {
          const s = statoCorrente(g.id);
          const presente = !!s && PRESENTI.includes(s);
          const assente = !!s && ASSENTI.includes(s);
          return (
            <li key={g.id} className="rounded-2xl border border-line bg-card p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="min-w-0 truncate text-base font-semibold">
                  {g.cognome} {g.nome}
                </p>
                <p className="shrink-0 text-sm text-muted">{s ? etichettaStato(s) : "Da segnare"}</p>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!modificabile}
                  onClick={() => imposta(g.id, presente ? null : "P")}
                  aria-pressed={presente}
                  className={cn(
                    "flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 text-base font-bold transition",
                    presente ? "border-ok bg-ok text-pure-white dark:text-[#0E1013]" : "border-line-strong text-ink active:bg-raised"
                  )}
                >
                  <Check size={20} aria-hidden /> Presente
                </button>
                <button
                  type="button"
                  disabled={!modificabile}
                  onClick={() => imposta(g.id, assente ? null : "AI")}
                  aria-pressed={assente}
                  className={cn(
                    "flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 text-base font-bold transition",
                    assente ? "border-danger bg-danger text-pure-white dark:text-[#0E1013]" : "border-line-strong text-ink active:bg-raised"
                  )}
                >
                  <X size={20} aria-hidden /> Assente
                </button>
              </div>
              {assente && s !== "I" && modificabile && (
                <button
                  type="button"
                  onClick={() => imposta(g.id, s === "AG" ? "AI" : "AG")}
                  aria-pressed={s === "AG"}
                  className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-medium text-muted"
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded border",
                      s === "AG" ? "border-ink bg-ink text-card" : "border-line-strong"
                    )}
                    aria-hidden
                  >
                    {s === "AG" && <Check size={14} />}
                  </span>
                  Assenza giustificata
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {/* Azioni fisse in basso, a portata di pollice */}
      {modificabile && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {esito && (
            <p role="status" className="mb-2 text-center text-sm font-medium text-ok">
              ● {esito}
            </p>
          )}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <button
              type="button"
              onClick={tuttiPresenti}
              disabled={conteggi.daSegnare === 0}
              className="min-h-13 rounded-xl border border-line-strong px-4 text-sm font-semibold text-ink disabled:opacity-50"
            >
              Segna tutti presenti
            </button>
            <button
              type="button"
              onClick={() => void salva()}
              disabled={salvando || modifiche.length === 0}
              className="min-h-13 rounded-xl bg-club px-4 text-base font-bold text-on-club disabled:opacity-60"
            >
              {salvando ? "Salvataggio…" : `Salva appello${modifiche.length ? ` (${modifiche.length})` : ""}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
