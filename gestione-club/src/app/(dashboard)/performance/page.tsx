import { Suspense } from "react";

import ReportTabsClient from "@/components/charts/ReportTabsClient";
import type { RpePerformanceRow } from "@/components/charts/ReportRpeClient";
import { PerformanceSkeleton } from "@/components/performance/PerformanceSkeleton";
import { getAppContext, getSupabaseServer } from "@/lib/app-context/server";
import { fetchAllSupabaseRows } from "@/lib/fetch-all-supabase-rows";
import { supabaseAdmin } from "@/lib/supabase-admin";

/*
 * La pagina risponde subito con la struttura (skeleton) e completa i dati
 * in streaming dentro <Suspense>: il primo byte arriva subito e le query
 * (prima in sequenza) partono tutte in parallelo.
 */
export default async function Page() {
  const ctx = await getAppContext();

  if (!ctx) return null;

  if (!ctx.club) {
    return (
      <div className="p-6 text-zinc-400">
        Nessun club selezionato. Seleziona prima un club.
      </div>
    );
  }

  return (
    <Suspense fallback={<PerformanceSkeleton />}>
      <PerformanceData />
    </Suspense>
  );
}

type SplitOption = { nome: string; tags: string | null };
type SessioneCatapult = { titolo: string; data: string | null; tags: string | null };

async function caricaSplit(clubId: string): Promise<SplitOption[]> {
  const supabase = await getSupabaseServer();
  const { data: rows } = await fetchAllSupabaseRows(
    supabase
      .from("catapult_data")
      .select("id, split_name, tags")
      .eq("club_id", clubId)
      .not("split_name", "is", null)
      .order("split_name", { ascending: true })
      .order("tags", { ascending: true })
      .order("id", { ascending: true })
  );

  const map = new Map<string, SplitOption>();
  for (const row of rows ?? []) {
    if (!row.split_name) continue;
    const chiave = `${row.split_name}__${row.tags ?? ""}`;
    if (!map.has(chiave)) map.set(chiave, { nome: row.split_name, tags: row.tags });
  }
  return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome));
}

async function caricaSessioni(
  clubId: string,
  squadraId: string | null
): Promise<SessioneCatapult[]> {
  const supabase = await getSupabaseServer();
  let query = supabase
    .from("catapult_data")
    .select("id, session_title, date, tags")
    .eq("club_id", clubId)
    .not("session_title", "is", null);

  if (squadraId) {
    query = query.or(`squadra_id.eq.${squadraId},squadra_id.is.null`);
  }

  const { data: rows } = await fetchAllSupabaseRows(
    query
      .order("date", { ascending: false })
      .order("session_title", { ascending: true })
      .order("id", { ascending: true })
  );

  const map = new Map<string, SessioneCatapult>();
  for (const row of rows ?? []) {
    if (!row.session_title) continue;
    const chiave = `${row.session_title}__${row.date ?? ""}`;
    if (!map.has(chiave)) {
      map.set(chiave, { titolo: row.session_title, data: row.date, tags: row.tags });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    (b.data ?? "").localeCompare(a.data ?? "")
  );
}

async function PerformanceData() {
  const ctx = await getAppContext();
  if (!ctx?.club) return null;

  const supabase = await getSupabaseServer();
  const clubId = ctx.club.id;
  const squadraId = ctx.squadra?.id ?? null;
  const tipoProfilo = ctx.profilo.tipoProfilo;

  let giocatoriQuery = supabase
    .from("giocatori")
    .select("id, id_atleta, nome, cognome, foto_url, accademia")
    .eq("club_id", clubId)
    .order("cognome", { ascending: true })
    .order("nome", { ascending: true });

  if (squadraId) giocatoriQuery = giocatoriQuery.eq("squadra_id", squadraId);

  const giocatoreCollegatoId =
    tipoProfilo === "giocatore" ? ctx.giocatoreId : null;

  let rpeQuery = supabaseAdmin
    .from("misurazioni_benessere")
    .select(
      "id, giocatore_id, data_compilazione, tipo_compilazione, seduta, rpe, minutaggio_lavoro"
    )
    .eq("club_id", clubId)
    .in("tipo_compilazione", ["campo", "palestra"])
    .not("rpe", "is", null)
    .order("data_compilazione", { ascending: false });

  if (squadraId) rpeQuery = rpeQuery.eq("squadra_id", squadraId);
  if (giocatoreCollegatoId) rpeQuery = rpeQuery.eq("giocatore_id", giocatoreCollegatoId);

  // Tutto in parallelo: prima erano query in sequenza.
  const [splitOptions, sessioniCatapult, giocatoriRes, rpeRes] = await Promise.all([
    caricaSplit(clubId),
    caricaSessioni(clubId, squadraId),
    giocatoriQuery,
    rpeQuery,
  ]);

  return (
    <ReportTabsClient
      clubId={clubId}
      squadraId={squadraId}
      coloreFlag={ctx.club.colore}
      clubLogoUrl={ctx.club.logoUrl}
      giocatori={giocatoriRes.data ?? []}
      rpeRows={(rpeRes.data ?? []) as unknown as RpePerformanceRow[]}
      splitOptions={splitOptions}
      sessioni={sessioniCatapult}
      tipoProfilo={tipoProfilo}
      giocatoreId={giocatoreCollegatoId}
    />
  );
}
