import { Plus } from "lucide-react";

import { AzionePagina } from "@/components/layout/AzionePagina";
import { RosaPerReparto, type RigaRosa } from "@/components/giocatori/RosaPerReparto";
import { AppCard } from "@/components/ui/AppCard";
import { ButtonLink } from "@/components/ui/Button";
import { getAppContext, getSupabaseServer } from "@/lib/app-context/server";
import {
  infoRuolo,
  normalizzaCategoria,
  normalizzaRuolo,
  repartoGiocatore,
} from "@/lib/giocatori/ruoli";
import {
  caricaPresenzeGiornaliere,
  isPresente,
} from "@/lib/presenze/presenze-giornaliere";

function isCompleannoOggi(dataNascita: string | null) {
  if (!dataNascita || dataNascita.length < 10) return false;
  const parti = new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Rome",
  }).formatToParts(new Date());
  const giorno = parti.find((p) => p.type === "day")?.value;
  const mese = parti.find((p) => p.type === "month")?.value;
  return dataNascita.slice(5, 7) === mese && dataNascita.slice(8, 10) === giorno;
}

function isoGiorniFa(giorni: number) {
  const d = new Date();
  d.setDate(d.getDate() - giorni);
  return d.toISOString().slice(0, 10);
}

type GiocatoreRow = {
  id: string;
  nome: string | null;
  cognome: string | null;
  data_nascita: string | null;
  categoria: string | null;
  ruolo_1: string | null;
  ruolo_2: string | null;
  reparto: string | null;
  attivo: boolean | null;
  accademia: boolean | null;
};

export default async function GiocatoriPage() {
  const [ctx, supabase] = await Promise.all([getAppContext(), getSupabaseServer()]);

  if (!ctx?.club) {
    return <AppCard>Nessun club selezionato.</AppCard>;
  }

  const clubId = ctx.club.id;
  const squadraId = ctx.squadra?.id ?? null;

  let qGiocatori = supabase
    .from("giocatori")
    .select("id, nome, cognome, data_nascita, categoria, ruolo_1, ruolo_2, reparto, attivo, accademia")
    .eq("club_id", clubId)
    .order("cognome", { ascending: true })
    .order("nome", { ascending: true });
  if (squadraId) qGiocatori = qGiocatori.eq("squadra_id", squadraId);

  let qInfortuni = supabase
    .from("infortuni")
    .select("giocatore_id")
    .eq("club_id", clubId)
    .neq("stato", "rientrato");
  if (squadraId) qInfortuni = qInfortuni.eq("squadra_id", squadraId);

  let qAcwr = supabase
    .from("catapult_acwr")
    .select("giocatore_id, data, acwr_ewma")
    .eq("club_id", clubId)
    .gte("data", isoGiorniFa(14))
    .order("data", { ascending: true });
  if (squadraId) qAcwr = qAcwr.eq("squadra_id", squadraId);

  const [giocatoriRes, infortuniRes, acwrRes, presenze] = await Promise.all([
    qGiocatori,
    qInfortuni,
    qAcwr,
    caricaPresenzeGiornaliere(supabase, { clubId, squadraId, dataDa: isoGiorniFa(70) }).catch(() => []),
  ]);

  if (giocatoriRes.error) {
    return <AppCard>Errore nel caricamento dei giocatori: {giocatoriRes.error.message}</AppCard>;
  }

  const infortunati = new Set(((infortuniRes.data ?? []) as { giocatore_id: string }[]).map((r) => r.giocatore_id));

  const acwr = new Map<string, number>();
  for (const r of (acwrRes.data ?? []) as { giocatore_id: string; acwr_ewma: number | null }[]) {
    if (r.acwr_ewma != null) acwr.set(r.giocatore_id, Math.round(Number(r.acwr_ewma) * 100) / 100);
  }

  // Ultime 8 sedute della squadra (giornate con presenze registrate).
  const giornateRegistrate = Array.from(
    new Set(presenze.filter((p) => p.registrata).map((p) => p.data))
  )
    .sort()
    .slice(-8);
  const ultime8 = new Set(giornateRegistrate);
  const presenzePer = new Map<string, number>();
  for (const p of presenze) {
    if (ultime8.has(p.data) && isPresente(p.stato)) {
      presenzePer.set(p.giocatore_id, (presenzePer.get(p.giocatore_id) ?? 0) + 1);
    }
  }

  const righe: RigaRosa[] = ((giocatoriRes.data ?? []) as GiocatoreRow[]).map((g) => {
    const ruolo = normalizzaRuolo(g.ruolo_1) ?? normalizzaRuolo(g.ruolo_2);
    const ruolo2 = normalizzaRuolo(g.ruolo_2);
    const info = infoRuolo(ruolo);
    const valoreAcwr = acwr.get(g.id) ?? null;
    const stato: RigaRosa["stato"] = !g.attivo
      ? "non_attivo"
      : infortunati.has(g.id)
        ? "infortunato"
        : valoreAcwr != null && valoreAcwr > 1.3
          ? "carico_alto"
          : "disponibile";

    return {
      id: g.id,
      nome: [g.cognome, g.nome].filter(Boolean).join(" ") || "Giocatore",
      ruolo,
      ruoloSecondario: ruolo2 && ruolo2 !== ruolo ? ruolo2 : null,
      linea: info?.linea ?? null,
      reparto: info?.reparto ?? repartoGiocatore(g.ruolo_1, g.ruolo_2, g.reparto),
      categoria: normalizzaCategoria(g.categoria) ?? g.categoria,
      annoNascita: g.data_nascita ? Number(g.data_nascita.slice(0, 4)) || null : null,
      compleanno: isCompleannoOggi(g.data_nascita),
      accademia: !!g.accademia,
      stato,
      presenze: giornateRegistrate.length
        ? { presenti: presenzePer.get(g.id) ?? 0, sedute: giornateRegistrate.length }
        : null,
      acwr: valoreAcwr,
      scadenzaCertificato: null,
    };
  });

  return (
    <>
      {(ctx.isAdmin || ctx.permessi === null || ctx.permessi.includes("giocatori")) && (
        <AzionePagina>
          <ButtonLink href="/giocatori/nuovo" variant="primary" icon={<Plus size={18} aria-hidden />}>
            Nuovo giocatore
          </ButtonLink>
        </AzionePagina>
      )}
      <RosaPerReparto righe={righe} isAdmin={ctx.isAdmin} />
    </>
  );
}
