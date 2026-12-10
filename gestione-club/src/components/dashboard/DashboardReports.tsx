import { getAppContext } from "@/lib/app-context/server";
import { FileText, ChevronRight } from "lucide-react";
import { getRecentReports } from "@/lib/services/dashboard.service";
import { formatDataIT } from "@/lib/date";

async function getThemeColor() {
  const ctx = await getAppContext();
  return ctx?.club?.colore ?? "#d71920";
}

export default async function DashboardReports() {
  const reports = await getRecentReports();
  const themeColor = await getThemeColor();

  return (
    <div className="rounded-2xl border border-white/10 bg-card p-4 sm:p-6">
      <h2 className="mb-5 text-lg font-bold text-white sm:text-xl">
        Report da leggere
      </h2>

      <div className="space-y-4">
        {reports.length === 0 && (
          <p className="text-zinc-500">Nessun report disponibile.</p>
        )}

        {reports.map((report) => (
          <div
            key={report.id}
            className="flex items-center gap-4 rounded-xl border border-white/10 p-4 transition hover:bg-white/5"
          >
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl border text-white"
              style={{
                borderColor: "color-mix(in srgb, var(--club) 40%, transparent)",
                color: "var(--club-ink)",
              }}
            >
              <FileText size={21} />
            </div>

            <div className="flex-1">
              <p className="font-bold text-white">{report.titolo}</p>

              <p className="text-sm text-zinc-500">
                Generato il{" "}
                {formatDataIT(report.created_at)}
              </p>
            </div>

            <ChevronRight
              size={20}
              style={{
                color: "var(--club-ink)",
              }}
            />
          </div>
        ))}
      </div>

      <button
        className="mt-5 w-full rounded-xl border py-3 text-sm font-bold transition hover:text-white"
        style={{
          color: "var(--club-ink)",
          borderColor: "color-mix(in srgb, var(--club) 33%, transparent)",
        }}
      >
        Vedi tutti i report
      </button>
    </div>
  );
}