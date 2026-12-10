// Prossima partita: card a tutto colore club (tema chiaro) e fascia
// orizzontale con convocati / confermati / disponibili (tema scuro).

import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock, MapPin } from "lucide-react";

import { urlImmagine } from "@/lib/immagini";
import type { ProssimaPartita as Partita } from "@/lib/services/dashboard-panoramica";
import { cn } from "@/lib/utils";

function dataEstesa(iso: string) {
  const s = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${iso}T12:00:00`)
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Stemma({ url, nome }: { url: string | null; nome: string | null }) {
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-pure-white/95 p-1.5">
      {url ? (
        <Image src={urlImmagine(url, 112)} alt="" width={48} height={48} className="h-full w-full object-contain" />
      ) : (
        <span className="font-display text-lg font-bold text-[#1F2329]">{(nome ?? "?").slice(0, 2).toUpperCase()}</span>
      )}
    </span>
  );
}

const pulsanteSuClub =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold transition";

export function CardProssimaPartita({ partita }: { partita: Partita }) {
  return (
    <section aria-labelledby="titolo-prossima-partita" className="flex h-full flex-col rounded-2xl bg-club p-5 text-on-club">
      <p className="text-sm font-semibold uppercase tracking-[0.08em] opacity-90">Prossima partita</p>
      <div className="mt-4 flex items-center gap-3">
        <Stemma url={partita.logoCasa} nome={partita.casa} />
        <span className="font-display text-xl font-semibold opacity-90">vs</span>
        <Stemma url={partita.logoFuori} nome={partita.fuori} />
      </div>
      <h2 id="titolo-prossima-partita" className="mt-3 font-display text-2xl font-semibold leading-tight">
        {partita.casa && partita.fuori ? (
          <>
            {partita.casa} <span className="opacity-80">vs</span> {partita.fuori}
          </>
        ) : (
          partita.titolo
        )}
      </h2>
      <ul className="mt-3 space-y-1.5 text-[0.9375rem]">
        <li className="flex items-center gap-2"><CalendarDays size={18} aria-hidden /> {dataEstesa(partita.data)}</li>
        {partita.ora && <li className="flex items-center gap-2"><Clock size={18} aria-hidden /> Ore {partita.ora}</li>}
        <li className="flex items-center gap-2"><MapPin size={18} aria-hidden /> {partita.luogo}</li>
      </ul>
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        <Link
          href={`/partite/${partita.id}#convocazioni`}
          className={cn(pulsanteSuClub, "bg-on-club text-club hover:opacity-90")}
        >
          Convocazioni
        </Link>
        <Link
          href={`/partite/${partita.id}`}
          className={cn(pulsanteSuClub, "border border-current hover:bg-on-club/10")}
        >
          Dettagli
        </Link>
      </div>
    </section>
  );
}

export function FasciaProssimaPartita({ partita }: { partita: Partita }) {
  const numeri = [
    { label: "Convocati", valore: partita.convocati },
    { label: "Titolari", valore: partita.titolari },
    { label: "Disponibili", valore: partita.disponibili },
  ];

  return (
    <section
      aria-label="Prossima partita"
      className="flex flex-col gap-4 rounded-2xl bg-club p-4 text-on-club sm:p-5 xl:flex-row xl:items-center"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Stemma url={partita.logoCasa} nome={partita.casa} />
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-[0.08em] opacity-90">Prossima partita</p>
          <p className="truncate font-display text-2xl font-semibold leading-tight">{partita.titolo}</p>
          <p className="truncate text-sm opacity-90">
            {dataEstesa(partita.data)}
            {partita.ora ? ` · ore ${partita.ora}` : ""} · {partita.luogo}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
      <dl className="grid flex-1 grid-cols-3 gap-2 sm:flex-none sm:gap-3">
        {numeri.map((n) => (
          <div key={n.label} className="min-w-24 rounded-xl bg-on-club/12 px-3 py-2 text-center">
            <dt className="text-xs font-semibold opacity-90">{n.label}</dt>
            <dd className="tabular font-display text-3xl font-semibold leading-none">{n.valore}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-2">
        <Link href={`/partite/${partita.id}#convocazioni`} className={cn(pulsanteSuClub, "bg-on-club text-club hover:opacity-90")}>
          Convocazioni
        </Link>
        <Link href={`/partite/${partita.id}`} className={cn(pulsanteSuClub, "border border-current hover:bg-on-club/10")}>
          Dettagli
        </Link>
      </div>
      </div>
    </section>
  );
}
