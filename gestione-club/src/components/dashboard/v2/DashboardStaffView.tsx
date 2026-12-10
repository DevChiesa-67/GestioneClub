import Link from "next/link";
import { ArrowRight, CalendarClock, MapPin } from "lucide-react";

import { GraficoAcwr } from "@/components/dashboard/v2/GraficoAcwr";
import { GraficoPresenze } from "@/components/dashboard/v2/GraficoPresenze";
import {
  CardProssimaPartita,
  FasciaProssimaPartita,
} from "@/components/dashboard/v2/ProssimaPartita";
import { AppCard } from "@/components/ui/AppCard";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { StatCard } from "@/components/ui/StatCard";
import type { DashboardPanoramica } from "@/lib/services/dashboard-panoramica";

function giornoBreve(iso: string) {
  return new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short" }).format(
    new Date(`${iso}T12:00:00`)
  );
}

export function DashboardStaffView({ d, saluto }: { d: DashboardPanoramica; saluto: string }) {
  return (
    <div className="min-w-0 space-y-5">
      <p className="font-display text-2xl font-semibold text-ink">
        {saluto}
        {d.nome ? `, ${d.nome}` : ""}
      </p>

      {/* Tema scuro: la partita è una fascia orizzontale in alto */}
      {d.prossimaPartita && (
        <div className="hidden dark:block">
          <FasciaProssimaPartita partita={d.prossimaPartita} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard title="Tesserati" value={d.tesserati} description="Giocatori attivi in rosa" />
        <StatCard
          title="Presenza media"
          value={d.presenzaMedia == null ? "—" : `${d.presenzaMedia}%`}
          description="Ultime 8 settimane"
        />
        <StatCard
          title="Infortunati"
          value={d.infortunati}
          description={d.infortunati ? <Badge tono="danger">Indisponibili</Badge> : "Nessuno"}
        />
        <StatCard title="Partite in programma" value={d.partiteInProgramma} description="Da oggi in avanti" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {/* Chiaro: presenze per settimana. Scuro: carico ACWR con fascia ottimale. */}
          <AppCard title="Presenze per settimana" className="h-full dark:hidden">
            <GraficoPresenze settimane={d.settimane} />
          </AppCard>
          <AppCard title="Carico ACWR della squadra" className="hidden h-full dark:block">
            <GraficoAcwr punti={d.acwrSquadra} />
          </AppCard>
        </div>

        <div className="dark:hidden">
          {d.prossimaPartita ? (
            <CardProssimaPartita partita={d.prossimaPartita} />
          ) : (
            <AppCard title="Prossima partita" className="h-full">
              <p className="text-sm text-muted">Nessuna partita in programma.</p>
            </AppCard>
          )}
        </div>
        <div className="hidden dark:block">
          <AppCard title="Presenze per settimana" className="h-full">
            <GraficoPresenze settimane={d.settimane} />
          </AppCard>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <AppCard
          title="Prossimi allenamenti"
          headerAction={
            <Link href="/allenamenti" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-club-ink hover:underline">
              Tutti <ArrowRight size={16} aria-hidden />
            </Link>
          }
        >
          {d.prossimiAllenamenti.length === 0 ? (
            <p className="text-sm text-muted">Nessun allenamento in programma.</p>
          ) : (
            <ul className="divide-y divide-line">
              {d.prossimiAllenamenti.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/allenamenti/${a.id}/modifica`}
                    className="flex min-h-14 items-center gap-3 py-2 hover:bg-raised sm:-mx-2 sm:rounded-xl sm:px-2"
                  >
                    <span className="w-24 shrink-0 text-sm font-semibold capitalize text-ink">{giornoBreve(a.date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{a.title || "Allenamento"}</span>
                      <span className="flex flex-wrap gap-x-3 text-sm text-muted">
                        {a.time && (
                          <span className="inline-flex items-center gap-1"><CalendarClock size={14} aria-hidden />{a.time}</span>
                        )}
                        <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden />{a.place}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </AppCard>

        <AppCard title="Da gestire">
          {d.daGestire.length === 0 ? (
            <p className="text-sm text-muted">
              <span className="font-semibold text-ok">● Tutto in ordine.</span> Nessuna azione in sospeso.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {d.daGestire.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <Badge tono={item.tono}>
                      {item.tono === "danger" ? "Urgente" : item.tono === "warn" ? "Attenzione" : "Promemoria"}
                    </Badge>
                    <span className="mt-1 block font-medium text-ink">{item.testo}</span>
                    <span className="block text-sm text-muted">{item.dettaglio}</span>
                  </span>
                  <ButtonLink href={item.href} variant="secondary" className="shrink-0">
                    {item.azione}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          )}
        </AppCard>
      </div>
    </div>
  );
}
