import { Suspense } from "react";
import { Plus } from "lucide-react";

import DashboardAttendance from "@/components/dashboard/DashboardAttendance";
import DashboardCommunications from "@/components/dashboard/DashboardCommunications";
import DashboardMedical from "@/components/dashboard/DashboardMedical";
import { DashboardStaffView } from "@/components/dashboard/v2/DashboardStaffView";
import { AzionePagina } from "@/components/layout/AzionePagina";
import { AppCard } from "@/components/ui/AppCard";
import { ButtonLink } from "@/components/ui/Button";
import { getAppContext } from "@/lib/app-context/server";
import { getDashboardPanoramica } from "@/lib/services/dashboard-panoramica";

function saluto() {
  const ora = Number(
    new Intl.DateTimeFormat("it-IT", { hour: "numeric", hour12: false, timeZone: "Europe/Rome" }).format(new Date())
  );
  if (ora < 13) return "Buongiorno";
  if (ora < 18) return "Buon pomeriggio";
  return "Buonasera";
}

function SkeletonDashboard() {
  return (
    <div className="space-y-5" aria-busy="true">
      <span className="sr-only">Caricamento dashboard…</span>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="skeleton h-72 rounded-2xl lg:col-span-2" />
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    </div>
  );
}

export default async function DashboardPage() {
  const ctx = await getAppContext();

  // Il profilo giocatore mantiene la propria vista personale.
  if (ctx?.isGiocatore) {
    return (
      <div className="min-w-0 space-y-5">
        <DashboardAttendance />
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
          <DashboardCommunications />
          <DashboardMedical />
        </div>
      </div>
    );
  }

  return (
    <>
      {(ctx?.isAdmin || ctx?.permessi === null || ctx?.permessi?.includes("allenamenti")) && (
        <AzionePagina>
          <ButtonLink href="/allenamenti" variant="primary" icon={<Plus size={18} aria-hidden />}>
            Nuova seduta
          </ButtonLink>
        </AzionePagina>
      )}
      <Suspense fallback={<SkeletonDashboard />}>
        <DashboardStaff />
      </Suspense>
    </>
  );
}

async function DashboardStaff() {
  const d = await getDashboardPanoramica();
  if (!d) {
    return <AppCard>Nessun club selezionato.</AppCard>;
  }

  return <DashboardStaffView d={d} saluto={saluto()} />;
}
