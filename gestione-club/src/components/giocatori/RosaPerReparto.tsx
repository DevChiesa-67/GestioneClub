// Rosa per reparto: due tabelle (Avanti / Trequarti) con ricerca e filtri
// per stato. La scheda con la foto resta nel dettaglio del giocatore.

"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Cake, Search } from "lucide-react";

import { impostaAccademiaGiocatore } from "@/app/(dashboard)/giocatori/actions";
import { Badge } from "@/components/ui/Badge";
import {
  LINEE_AVANTI,
  LINEE_TREQUARTI,
  type Linea,
  type Reparto,
} from "@/lib/giocatori/ruoli";
import { cn } from "@/lib/utils";

export type StatoRosa = "disponibile" | "carico_alto" | "infortunato" | "non_attivo";

export type RigaRosa = {
  id: string;
  nome: string;
  ruolo: string | null;
  ruoloSecondario: string | null;
  linea: Linea | null;
  reparto: Reparto | null;
  categoria: string | null;
  annoNascita: number | null;
  compleanno: boolean;
  accademia: boolean;
  stato: StatoRosa;
  presenze: { presenti: number; sedute: number } | null;
  acwr: number | null;
  /** Non c'è ancora un campo nel database: sempre null per ora. */
  scadenzaCertificato: string | null;
};

const STATI: { chiave: StatoRosa; label: string; tono: "ok" | "warn" | "danger" | "neutral" }[] = [
  { chiave: "disponibile", label: "Disponibile", tono: "ok" },
  { chiave: "carico_alto", label: "Carico alto", tono: "warn" },
  { chiave: "infortunato", label: "Infortunato", tono: "danger" },
  { chiave: "non_attivo", label: "Non attivo", tono: "neutral" },
];

function badgeStato(stato: StatoRosa) {
  const s = STATI.find((x) => x.chiave === stato)!;
  return <Badge tono={s.tono}>{s.label}</Badge>;
}

function TabellaReparto({
  titolo,
  linee,
  righe,
  isAdmin,
}: {
  titolo: Reparto;
  linee: Linea[];
  righe: RigaRosa[];
  isAdmin: boolean;
}) {
  const [inCorso, startTransition] = useTransition();
  const gruppi = [
    ...linee.map((linea) => ({ linea: linea as string, righe: righe.filter((r) => r.linea === linea) })),
  ].filter((g) => g.righe.length > 0);

  return (
    <section aria-labelledby={`rep-${titolo}`} className="rounded-2xl border border-line bg-card">
      <header className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
        <h2 id={`rep-${titolo}`} className="font-display text-2xl font-semibold text-ink">
          {titolo}
        </h2>
        <span className="text-sm text-muted">{righe.length} giocatori</span>
      </header>

      {righe.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">Nessun giocatore con questi filtri.</p>
      ) : (
        <div className="overflow-x-auto scrollbar-gestionale">
          <table className="w-full min-w-[760px] text-left text-[0.9375rem]">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="sticky left-0 z-10 bg-card sm:static px-4 py-2.5 font-medium sm:px-5">Giocatore</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Ruolo</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Stato</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Presenze (ult. 8)</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">ACWR</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Cert. medico</th>
                {isAdmin && <th scope="col" className="px-3 py-2.5 font-medium"><span className="sr-only">Accademia</span></th>}
              </tr>
            </thead>
            {gruppi.map((gruppo) => (
              <tbody key={gruppo.linea}>
                <tr className="bg-raised">
                  <th colSpan={isAdmin ? 7 : 6} scope="colgroup" className="px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted sm:px-5">
                    {gruppo.linea}
                  </th>
                </tr>
                {gruppo.righe.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-0 hover:bg-raised/60">
                    <th scope="row" className="sticky left-0 z-10 bg-card px-4 py-2 font-medium sm:static sm:px-5">
                      <Link href={`/giocatori/${r.id}`} className="inline-flex min-h-11 items-center gap-2 text-ink hover:text-club-ink hover:underline">
                        {r.nome}
                        {r.compleanno && (
                          <Cake size={16} className="text-warn" aria-label="Compleanno oggi" />
                        )}
                      </Link>
                      <span className="block text-sm font-normal text-muted">
                        {[r.categoria, r.annoNascita].filter(Boolean).join(" · ") || " "}
                      </span>
                    </th>
                    <td className="px-3 py-2 text-ink">
                      {r.ruolo ?? <span className="text-muted">Da impostare</span>}
                      {r.ruoloSecondario && <span className="block text-sm text-muted">{r.ruoloSecondario}</span>}
                    </td>
                    <td className="px-3 py-2">{badgeStato(r.stato)}</td>
                    <td className="tabular px-3 py-2 text-right text-ink">
                      {r.presenze ? `${r.presenze.presenti}/${r.presenze.sedute}` : <span className="text-muted">—</span>}
                    </td>
                    <td
                      className={cn(
                        "tabular px-3 py-2 text-right",
                        r.acwr != null && r.acwr > 1.3 ? "font-semibold text-warn" : "text-ink"
                      )}
                    >
                      {r.acwr != null ? (
                        <>
                          {r.acwr > 1.3 && <span aria-hidden>▲ </span>}
                          {r.acwr.toLocaleString("it-IT", { minimumFractionDigits: 2 })}
                        </>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-sm text-muted">{r.scadenzaCertificato ?? "Non registrato"}</td>
                    {isAdmin && (
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          disabled={inCorso}
                          onClick={() => startTransition(() => impostaAccademiaGiocatore(r.id, !r.accademia))}
                          aria-pressed={r.accademia}
                          aria-label={r.accademia ? `Rimuovi ${r.nome} da Accademia` : `Aggiungi ${r.nome} ad Accademia`}
                          title={r.accademia ? "In Accademia" : "Aggiungi ad Accademia"}
                          className={cn(
                            "tap inline-flex items-center justify-center rounded-lg border text-sm font-bold",
                            r.accademia ? "border-warn bg-warn-bg text-warn" : "border-line text-muted hover:text-ink"
                          )}
                        >
                          A
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </section>
  );
}

export function RosaPerReparto({ righe, isAdmin }: { righe: RigaRosa[]; isAdmin: boolean }) {
  const [cerca, setCerca] = useState("");
  const [filtro, setFiltro] = useState<StatoRosa | "tutti">("tutti");

  const conteggi = useMemo(() => {
    const c: Record<string, number> = { tutti: righe.length };
    for (const s of STATI) c[s.chiave] = righe.filter((r) => r.stato === s.chiave).length;
    return c;
  }, [righe]);

  const filtrate = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return righe.filter(
      (r) =>
        (filtro === "tutti" || r.stato === filtro) &&
        (!q || r.nome.toLowerCase().includes(q) || (r.ruolo ?? "").toLowerCase().includes(q))
    );
  }, [righe, cerca, filtro]);

  const avanti = filtrate.filter((r) => r.reparto === "Avanti");
  const trequarti = filtrate.filter((r) => r.reparto === "Trequarti");
  const senzaRuolo = filtrate.filter((r) => !r.reparto || !r.linea);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative w-full lg:max-w-xs">
          <span className="sr-only">Cerca giocatore o ruolo</span>
          <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
            placeholder="Cerca giocatore o ruolo"
            className="min-h-11 w-full rounded-xl border border-line-strong bg-card pl-10 pr-3 text-base text-ink placeholder:text-muted outline-none focus:border-club"
          />
        </label>
        <div role="group" aria-label="Filtra per stato" className="flex flex-wrap gap-2">
          {[{ chiave: "tutti" as const, label: "Tutti" }, ...STATI].map((s) => {
            const attivo = filtro === s.chiave;
            return (
              <button
                key={s.chiave}
                type="button"
                onClick={() => setFiltro(s.chiave)}
                aria-pressed={attivo}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition",
                  attivo ? "border-club bg-club-soft text-club-ink" : "border-line bg-card text-ink hover:bg-raised"
                )}
              >
                {s.label}
                <span className="tabular rounded-full bg-raised px-2 text-xs text-muted">{conteggi[s.chiave]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <TabellaReparto titolo="Avanti" linee={LINEE_AVANTI} righe={avanti} isAdmin={isAdmin} />
      <TabellaReparto titolo="Trequarti" linee={LINEE_TREQUARTI} righe={trequarti} isAdmin={isAdmin} />

      {senzaRuolo.length > 0 && (
        <section className="rounded-2xl border border-dashed border-line-strong bg-card p-4 sm:p-5">
          <h2 className="font-display text-xl font-semibold text-ink">Ruolo da impostare ({senzaRuolo.length})</h2>
          <p className="mt-1 text-sm text-muted">Questi giocatori hanno un ruolo non riconosciuto: aprili e scegli il ruolo dal menu.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {senzaRuolo.map((r) => (
              <li key={r.id}>
                <Link href={`/giocatori/${r.id}/modifica`} className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm font-medium text-ink hover:bg-raised">
                  {r.nome}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
