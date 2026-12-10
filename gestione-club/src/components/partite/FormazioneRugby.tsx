// src/components/partite/FormazioneRugby.tsx
//
// Matchday / Formazione: campo con i titolari 1–15 nella disposizione
// rugby (avanti e trequarti separati), panchina 16–23 con i posti liberi
// in evidenza, controlli prima della pubblicazione.
//
// Spostare un giocatore:
//  · trascinandolo (mouse) su un posto del campo o della panchina;
//  · oppure toccandolo/selezionandolo e poi toccando il posto di arrivo
//    (funziona da telefono e da tastiera).
// Se il posto è occupato da un altro titolare i due si scambiano.

"use client";

import { useMemo, useState, type DragEvent } from "react";
import Image from "next/image";
import { AlertTriangle, CheckCircle2, Eye, FileText, Search, Send, Trash2, X } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { urlImmagine } from "@/lib/immagini";
import { cn } from "@/lib/utils";

export type GiocatoreFormazione = {
  id: string;
  nome: string | null;
  cognome: string | null;
  foto_url?: string | null;
};

export type SlotTitolare = {
  posizione: string;
  label: string;
  numero: number;
  giocatore: GiocatoreFormazione | null;
  capitano?: boolean;
  vicecapitano?: boolean;
};

export type StatoGiocatore = { infortunato: boolean; acwr: number | null };

type Destinazione =
  | { tipo: "titolare"; posizione: string; numero: number }
  | { tipo: "panchina"; numero: number }
  | { tipo: "fuori" };

type Props = {
  titolari: SlotTitolare[];
  /** Giocatori in panchina con il loro numero (16–23) o null. */
  panchina: { giocatore: GiocatoreFormazione; numero: number | null }[];
  disponibili: GiocatoreFormazione[];
  statoGiocatori: Record<string, StatoGiocatore>;
  /** Ruoli normalizzati del giocatore (es. "pilone_sx", "tallonatore"). */
  ruoliDi: (giocatoreId: string) => string[];
  modificabile: boolean;
  inCorso: boolean;
  avvisoExtra?: string | null;
  onTitolare: (posizione: string, giocatoreId: string, numero: number) => void;
  onScambia: (a: { posizione: string; numero: number }, b: { posizione: string; numero: number }) => void;
  onPanchina: (giocatoreId: string, numero: number | null) => void;
  onFuori: (giocatoreId: string) => void;
  /** Ciclo nessuno → capitano → vicecapitano. */
  onCapitano: (giocatoreId: string) => void;
  onSalvaBozza: () => void;
  onPubblica: () => void;
  onPulisci: () => void;
  onAnteprima: () => void;
  onPdf: () => void;
};

/* Disposizione: prima linea 1-2-3, seconda 4-5, terza 6-8-7;
   poi 9, 10, 12-13, ali 11 e 14, estremo 15. */
const RIGHE_AVANTI = [[1, 2, 3], [4, 5], [6, 8, 7]];
const RIGHE_TREQUARTI = [[9], [10], [12, 13], [11, 14], [15]];
const NUMERI_PANCHINA = [16, 17, 18, 19, 20, 21, 22, 23];
const SOGLIA_ACWR = 1.3;

function nomeBreve(g: GiocatoreFormazione | null) {
  if (!g) return "";
  const cognome = g.cognome ?? "";
  const iniziale = g.nome ? `${g.nome[0]}.` : "";
  return `${cognome} ${iniziale}`.trim() || "Giocatore";
}

function nomeCompleto(g: GiocatoreFormazione) {
  return [g.cognome, g.nome].filter(Boolean).join(" ") || "Giocatore";
}

function Foto({ g, size = 40 }: { g: GiocatoreFormazione; size?: number }) {
  if (g.foto_url) {
    return (
      <Image
        src={urlImmagine(g.foto_url, size * 2)}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-raised text-sm font-semibold text-muted ring-1 ring-line"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {(g.cognome?.[0] ?? "") + (g.nome?.[0] ?? "")}
    </span>
  );
}

function BadgeStato({ stato }: { stato?: StatoGiocatore }) {
  if (!stato) return null;
  if (stato.infortunato) return <Badge tono="danger">Infortunato</Badge>;
  if (stato.acwr != null && stato.acwr > SOGLIA_ACWR) {
    return <Badge tono="warn">ACWR {stato.acwr.toLocaleString("it-IT")}</Badge>;
  }
  return null;
}

export function FormazioneRugby(props: Props) {
  const {
    titolari,
    panchina,
    disponibili,
    statoGiocatori,
    ruoliDi,
    modificabile,
    inCorso,
    avvisoExtra,
  } = props;

  const [selezionato, setSelezionato] = useState<string | null>(null);
  const [sopra, setSopra] = useState<string | null>(null);
  const [cerca, setCerca] = useState("");

  const perNumero = useMemo(() => new Map(titolari.map((s) => [s.numero, s])), [titolari]);
  const slotDiGiocatore = useMemo(() => {
    const m = new Map<string, SlotTitolare>();
    for (const s of titolari) if (s.giocatore) m.set(s.giocatore.id, s);
    return m;
  }, [titolari]);

  /* Panchina: numero -> giocatore; quelli senza numero occupano i posti liberi. */
  const postiPanchina = useMemo(() => {
    const posti = new Map<number, GiocatoreFormazione | null>(NUMERI_PANCHINA.map((n) => [n, null]));
    const senzaNumero: GiocatoreFormazione[] = [];
    for (const p of panchina) {
      if (p.numero != null && posti.has(p.numero) && !posti.get(p.numero)) posti.set(p.numero, p.giocatore);
      else senzaNumero.push(p.giocatore);
    }
    return { posti, senzaNumero };
  }, [panchina]);

  const tuttiInPanchina = panchina.map((p) => p.giocatore);
  const tutti = useMemo(() => {
    const m = new Map<string, GiocatoreFormazione>();
    for (const g of [...disponibili, ...tuttiInPanchina]) m.set(g.id, g);
    for (const s of titolari) if (s.giocatore) m.set(s.giocatore.id, s.giocatore);
    return m;
  }, [disponibili, tuttiInPanchina, titolari]);

  /* ---------- spostamenti ---------- */

  function sposta(giocatoreId: string, dest: Destinazione) {
    if (!modificabile) return;
    const origine = slotDiGiocatore.get(giocatoreId);

    if (dest.tipo === "titolare") {
      const occupante = perNumero.get(dest.numero)?.giocatore;
      if (occupante?.id === giocatoreId) return;
      if (origine && occupante) {
        props.onScambia(
          { posizione: origine.posizione, numero: origine.numero },
          { posizione: dest.posizione, numero: dest.numero }
        );
      } else {
        props.onTitolare(dest.posizione, giocatoreId, dest.numero);
      }
    } else if (dest.tipo === "panchina") {
      const occupante = postiPanchina.posti.get(dest.numero);
      if (occupante && occupante.id !== giocatoreId) {
        // Chi occupava il posto perde il numero ma resta in panchina.
        props.onPanchina(occupante.id, null);
      }
      props.onPanchina(giocatoreId, dest.numero);
    } else {
      props.onFuori(giocatoreId);
    }
    setSelezionato(null);
  }

  function onDragStart(e: DragEvent, giocatoreId: string) {
    e.dataTransfer.setData("text/plain", giocatoreId);
    e.dataTransfer.effectAllowed = "move";
    setSelezionato(giocatoreId);
  }

  function propsDestinazione(chiave: string, dest: Destinazione) {
    return {
      onDragOver: (e: DragEvent) => {
        if (!modificabile) return;
        e.preventDefault();
        setSopra(chiave);
      },
      onDragLeave: () => setSopra((v) => (v === chiave ? null : v)),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setSopra(null);
        const id = e.dataTransfer.getData("text/plain");
        if (id) sposta(id, dest);
      },
    };
  }

  /* ---------- controlli ---------- */

  const controlli = useMemo(() => {
    const out: { tono: "ok" | "warn" | "danger"; testo: string }[] = [];
    const titolariVuoti = titolari.filter((s) => !s.giocatore).length;
    out.push(
      titolariVuoti === 0
        ? { tono: "ok", testo: "Titolari: 15 su 15" }
        : { tono: "danger", testo: `Titolari: ${titolariVuoti} ${titolariVuoti === 1 ? "posto libero" : "posti liberi"}` }
    );

    const liberiPanchina = Math.max(0, NUMERI_PANCHINA.length - panchina.length);
    out.push(
      liberiPanchina === 0
        ? { tono: "ok", testo: "Panchina: 8 su 8" }
        : { tono: "warn", testo: `Panchina: ${liberiPanchina} ${liberiPanchina === 1 ? "posto libero" : "posti liberi"}` }
    );

    const ruoliPanchina = panchina.flatMap((p) => ruoliDi(p.giocatore.id));
    const pilone = ruoliPanchina.some((r) => r.startsWith("pilone"));
    const tallonatore = ruoliPanchina.includes("tallonatore");
    if (pilone && tallonatore) {
      out.push({ tono: "ok", testo: "Prima linea coperta in panchina" });
    } else {
      const manca = [!pilone && "un pilone", !tallonatore && "un tallonatore"].filter(Boolean).join(" e ");
      out.push({ tono: "danger", testo: `Prima linea non coperta in panchina: manca ${manca}` });
    }

    const aRischio = titolari
      .filter((s) => s.giocatore)
      .flatMap((s) => {
        const st = statoGiocatori[s.giocatore!.id];
        if (st?.infortunato) return [`${s.numero} ${nomeBreve(s.giocatore)} è infortunato`];
        if (st?.acwr != null && st.acwr > SOGLIA_ACWR) {
          return [`${s.numero} ${nomeBreve(s.giocatore)}: ACWR ${st.acwr.toLocaleString("it-IT")}`];
        }
        return [];
      });
    if (aRischio.length === 0) {
      out.push({ tono: "ok", testo: "Nessun titolare infortunato o con ACWR sopra 1,3" });
    } else {
      for (const t of aRischio) out.push({ tono: "warn", testo: t });
    }

    if (avvisoExtra) out.push({ tono: "danger", testo: avvisoExtra });
    return out;
  }, [titolari, panchina, statoGiocatori, ruoliDi, avvisoExtra]);

  const problemi = controlli.filter((c) => c.tono !== "ok").length;

  const disponibiliFiltrati = disponibili.filter((g) =>
    nomeCompleto(g).toLowerCase().includes(cerca.trim().toLowerCase())
  );

  /* ---------- render ---------- */

  function posto(numero: number) {
    const slot = perNumero.get(numero)!;
    const g = slot.giocatore;
    const chiave = `t-${numero}`;
    const stato = g ? statoGiocatori[g.id] : undefined;
    const selezionatoQui = g && selezionato === g.id;
    const destinazione: Destinazione = { tipo: "titolare", posizione: slot.posizione, numero };

    return (
      <div
        {...propsDestinazione(chiave, destinazione)}
        className={cn(
          "@container relative w-full max-w-[11.5rem] rounded-xl border bg-card transition",
          g ? "border-line" : "border-dashed border-club/60 bg-club-soft",
          sopra === chiave && "ring-2 ring-club",
          selezionatoQui && "ring-2 ring-club"
        )}
      >
        <button
          type="button"
          draggable={modificabile && !!g}
          onDragStart={(e) => g && onDragStart(e, g.id)}
          onClick={() => {
            if (selezionato && selezionato !== g?.id) sposta(selezionato, destinazione);
            else if (g && modificabile) setSelezionato(selezionatoQui ? null : g.id);
          }}
          aria-pressed={selezionatoQui || undefined}
          aria-label={
            g
              ? `${numero} ${slot.label}: ${nomeCompleto(g)}${selezionato && selezionato !== g.id ? ". Tocca per scambiare" : ""}`
              : `${numero} ${slot.label}: posto libero${selezionato ? ". Tocca per assegnare" : ""}`
          }
          className="flex min-h-14 w-full flex-col items-center gap-1 p-2 text-center @[9rem]:flex-row @[9rem]:gap-2 @[9rem]:text-left"
        >
          <span
            className={cn(
              "tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-lg font-semibold",
              g ? "bg-club text-on-club" : "bg-card text-club-ink ring-1 ring-club/50"
            )}
          >
            {numero}
          </span>
          <span className="w-full min-w-0 flex-1">
            <span className={cn("block truncate text-sm font-semibold", g ? "text-ink" : "text-club-ink")}>
              {g ? nomeBreve(g) : "Libero"}
              {slot.capitano && <span className="ml-1 text-xs font-bold text-club-ink">(C)</span>}
              {slot.vicecapitano && <span className="ml-1 text-xs font-bold text-club-ink">(VC)</span>}
            </span>
            <span className="hidden truncate text-xs text-muted @[9rem]:block">{slot.label}</span>
          </span>
        </button>
        {stato && (stato.infortunato || (stato.acwr ?? 0) > SOGLIA_ACWR) && (
          <div className="px-2 pb-2">
            <BadgeStato stato={stato} />
          </div>
        )}
      </div>
    );
  }

  function righe(righe: number[][]) {
    return (
      <div className="space-y-2">
        {righe.map((riga) => (
          <div
            key={riga.join("-")}
            className={cn("grid gap-2", riga.length === 1 ? "grid-cols-1" : riga.length === 2 ? "grid-cols-2" : "grid-cols-3")}
          >
            {riga.map((n) => (
              <div
                key={n}
                className={cn(
                  "flex justify-center",
                  // ali sui lati
                  riga.length === 2 && riga[0] === 11 && (n === 11 ? "justify-start" : "justify-end")
                )}
              >
                {posto(n)}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  const giocatoreSelezionato = selezionato ? tutti.get(selezionato) : null;

  return (
    <div className="space-y-4">
      {/* Barra azioni */}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={props.onAnteprima} icon={<Eye size={18} aria-hidden />}>
          Anteprima
        </Button>
        <Button onClick={props.onPdf} icon={<FileText size={18} aria-hidden />}>
          PDF
        </Button>
        {modificabile && (
          <Button variant="ghost" onClick={props.onPulisci} icon={<Trash2 size={18} aria-hidden />}>
            Svuota
          </Button>
        )}
        <span className="flex-1" />
        {modificabile && (
          <>
            <Button onClick={props.onSalvaBozza} disabled={inCorso}>
              {inCorso ? "Salvataggio…" : "Salva bozza"}
            </Button>
            <Button variant="primary" onClick={props.onPubblica} disabled={inCorso} icon={<Send size={18} aria-hidden />}>
              Pubblica convocazione
            </Button>
          </>
        )}
      </div>

      {giocatoreSelezionato && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-club/40 bg-club-soft px-3 py-2 text-sm text-ink"
        >
          <span className="min-w-0 flex-1">
            <strong>{nomeCompleto(giocatoreSelezionato)}</strong> selezionato: tocca un posto del campo o della panchina.
          </span>
          {modificabile && slotDiGiocatore.has(giocatoreSelezionato.id) && (
            <Button variant="ghost" onClick={() => props.onCapitano(giocatoreSelezionato.id)}>
              Capitano / Vice
            </Button>
          )}
          {slotDiGiocatore.has(giocatoreSelezionato.id) || panchina.some((p) => p.giocatore.id === giocatoreSelezionato.id) ? (
            <Button variant="ghost" onClick={() => sposta(giocatoreSelezionato.id, { tipo: "fuori" })}>
              Togli dalla partita
            </Button>
          ) : null}
          <button
            type="button"
            onClick={() => setSelezionato(null)}
            aria-label="Annulla selezione"
            className="tap flex items-center justify-center rounded-lg text-muted hover:bg-raised"
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* Campo */}
        <section aria-label="Campo: titolari 1–15" className="rounded-2xl border border-line bg-card p-3 sm:p-4">
          <div className="rounded-xl bg-[color-mix(in_srgb,var(--ok)_8%,var(--card))] p-3 sm:p-4">
            <h3 className="mb-2 flex items-center justify-between font-display text-lg font-semibold text-ink">
              Avanti <span className="text-sm font-normal text-muted">1–8</span>
            </h3>
            {righe(RIGHE_AVANTI)}
            <div className="my-4 border-t-2 border-dashed border-line-strong" aria-hidden />
            <h3 className="mb-2 flex items-center justify-between font-display text-lg font-semibold text-ink">
              Trequarti <span className="text-sm font-normal text-muted">9–15</span>
            </h3>
            {righe(RIGHE_TREQUARTI)}
          </div>
        </section>

        <div className="space-y-4">
          {/* Panchina */}
          <section aria-label="Panchina 16–23" className="rounded-2xl border border-line bg-card p-3 sm:p-4">
            <h3 className="mb-2 flex items-center justify-between font-display text-lg font-semibold text-ink">
              Panchina
              <span className="text-sm font-normal text-muted">{panchina.length}/8</span>
            </h3>
            <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {NUMERI_PANCHINA.map((n) => {
                const g = postiPanchina.posti.get(n) ?? null;
                const chiave = `p-${n}`;
                const dest: Destinazione = { tipo: "panchina", numero: n };
                const selezionatoQui = g && selezionato === g.id;
                return (
                  <li
                    key={n}
                    {...propsDestinazione(chiave, dest)}
                    className={cn(
                      "rounded-xl border transition",
                      g ? "border-line bg-card" : "border-dashed border-club/60 bg-club-soft",
                      (sopra === chiave || selezionatoQui) && "ring-2 ring-club"
                    )}
                  >
                    <button
                      type="button"
                      draggable={modificabile && !!g}
                      onDragStart={(e) => g && onDragStart(e, g.id)}
                      onClick={() => {
                        if (selezionato && selezionato !== g?.id) sposta(selezionato, dest);
                        else if (g && modificabile) setSelezionato(selezionatoQui ? null : g.id);
                      }}
                      aria-label={g ? `${n}: ${nomeCompleto(g)}` : `${n}: posto libero`}
                      className="flex min-h-12 w-full items-center gap-2 px-2 text-left"
                    >
                      <span className="tabular w-7 shrink-0 text-center font-display text-lg font-semibold text-muted">{n}</span>
                      <span className={cn("min-w-0 flex-1 truncate text-sm", g ? "font-semibold text-ink" : "font-semibold text-club-ink")}>
                        {g ? nomeBreve(g) : "Posto libero"}
                      </span>
                      {g && statoGiocatori[g.id]?.infortunato && <span className="text-danger" aria-label="Infortunato">✕</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {postiPanchina.senzaNumero.length > 0 && (
              <p className="mt-2 text-sm text-warn">
                ▲ In panchina senza numero: {postiPanchina.senzaNumero.map(nomeBreve).join(", ")}. Trascinali su un posto 16–23.
              </p>
            )}
          </section>

          {/* Controlli */}
          <section aria-label="Controlli prima della pubblicazione" className="rounded-2xl border border-line bg-card p-3 sm:p-4">
            <h3 className="mb-2 font-display text-lg font-semibold text-ink">
              Controlli {problemi > 0 ? <span className="text-warn">({problemi})</span> : <span className="text-ok">✓</span>}
            </h3>
            <ul className="space-y-1.5">
              {controlli.map((c, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  {c.tono === "ok" ? (
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden />
                  ) : (
                    <AlertTriangle size={18} className={cn("mt-0.5 shrink-0", c.tono === "danger" ? "text-danger" : "text-warn")} aria-hidden />
                  )}
                  <span className={cn(c.tono === "ok" ? "text-muted" : "font-medium text-ink")}>
                    <span className="sr-only">{c.tono === "ok" ? "OK: " : "Da verificare: "}</span>
                    {c.testo}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* Disponibili */}
      {modificabile && (
        <section
          aria-label="Giocatori disponibili"
          {...propsDestinazione("fuori", { tipo: "fuori" })}
          className={cn("rounded-2xl border border-line bg-card p-3 sm:p-4", sopra === "fuori" && "ring-2 ring-club")}
        >
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h3 className="font-display text-lg font-semibold text-ink">
              Non convocati <span className="text-sm font-normal text-muted">({disponibili.length})</span>
            </h3>
            <label className="relative ml-auto w-full sm:w-64">
              <span className="sr-only">Cerca giocatore</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                value={cerca}
                onChange={(e) => setCerca(e.target.value)}
                placeholder="Cerca giocatore"
                className="min-h-11 w-full rounded-xl border border-line-strong bg-card pl-9 pr-3 text-sm text-ink placeholder:text-muted outline-none focus:border-club"
              />
            </label>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {disponibiliFiltrati.map((g) => {
              const sel = selezionato === g.id;
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => onDragStart(e, g.id)}
                    onClick={() => setSelezionato(sel ? null : g.id)}
                    aria-pressed={sel}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 rounded-xl border border-line px-2 text-left transition hover:bg-raised",
                      sel && "ring-2 ring-club"
                    )}
                  >
                    <Foto g={g} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{nomeCompleto(g)}</span>
                      <span className="block truncate text-xs text-muted">
                        {ruoliDi(g.id).map((r) => r.replaceAll("_", " ")).join(" / ") || "Ruolo non impostato"}
                      </span>
                    </span>
                    <BadgeStato stato={statoGiocatori[g.id]} />
                  </button>
                </li>
              );
            })}
            {disponibiliFiltrati.length === 0 && (
              <li className="text-sm text-muted">Nessun giocatore.</li>
            )}
          </ul>
          <p className="mt-3 text-sm text-muted">
            Trascina un giocatore sul campo o in panchina, oppure toccalo e poi tocca il posto. Trascinalo qui per toglierlo dalla partita.
          </p>
        </section>
      )}
    </div>
  );
}
