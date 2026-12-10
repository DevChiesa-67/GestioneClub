// src/lib/services/dashboard-panoramica.ts
//
// Dati della nuova Dashboard dello staff, caricati in parallelo con il
// contesto condiviso (una sola richiesta di sessione/profilo/club).
// Solo letture: nessuna modifica al database.

import { getAppContext, getSupabaseServer } from "@/lib/app-context/server";
import {
  caricaPresenzeGiornaliere,
  isPresente,
} from "@/lib/presenze/presenze-giornaliere";
import { getUpcomingAllenamenti, getUpcomingPartite } from "./dashboard.service";

export type SettimanaPresenze = {
  /** Lunedì della settimana, ISO. */
  inizio: string;
  etichetta: string;
  percentuale: number;
  presenti: number;
  totale: number;
};

export type PuntoAcwr = { data: string; valore: number };

export type GiocatoreAcwrAlto = {
  id: string;
  nome: string;
  acwr: number;
};

export type ProssimaPartita = {
  id: string;
  titolo: string;
  casa: string | null;
  fuori: string | null;
  logoCasa: string | null;
  logoFuori: string | null;
  data: string;
  ora: string;
  luogo: string;
  convocati: number;
  titolari: number;
  disponibili: number;
};

export type DaGestire = {
  id: string;
  tono: "warn" | "danger" | "info";
  testo: string;
  dettaglio: string;
  azione: string;
  href: string;
};

export type DashboardPanoramica = {
  nome: string | null;
  tesserati: number;
  presenzaMedia: number | null;
  infortunati: number;
  partiteInProgramma: number;
  settimane: SettimanaPresenze[];
  acwrSquadra: PuntoAcwr[];
  prossimaPartita: ProssimaPartita | null;
  prossimiAllenamenti: Awaited<ReturnType<typeof getUpcomingAllenamenti>>;
  daGestire: DaGestire[];
};

const SOGLIA_ACWR_ALTA = 1.3;
const POSTI_MATCHDAY = 23;

function lunedi(dataIso: string) {
  const d = new Date(`${dataIso}T12:00:00`);
  const giorno = (d.getDay() + 6) % 7; // 0 = lunedì
  d.setDate(d.getDate() - giorno);
  return d.toISOString().slice(0, 10);
}

function isoGiorniFa(giorni: number) {
  const d = new Date();
  d.setDate(d.getDate() - giorni);
  return d.toISOString().slice(0, 10);
}

function etichettaSettimana(inizio: string) {
  return new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit" }).format(
    new Date(`${inizio}T12:00:00`)
  );
}

export async function getDashboardPanoramica(): Promise<DashboardPanoramica | null> {
  const [supabase, ctx] = await Promise.all([getSupabaseServer(), getAppContext()]);
  if (!ctx?.club) return null;

  const clubId = ctx.club.id;
  const squadraId = ctx.squadra?.id ?? null;
  const oggi = new Date().toISOString().slice(0, 10);
  const da8Settimane = lunedi(isoGiorniFa(7 * 7));

  let qTesserati = supabase
    .from("giocatori")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)
    .eq("attivo", true);
  if (squadraId) qTesserati = qTesserati.eq("squadra_id", squadraId);

  let qInfortuni = supabase
    .from("infortuni")
    .select("id, giocatore_id, data_rientro, giocatori:giocatore_id (nome, cognome)")
    .eq("club_id", clubId)
    .neq("stato", "rientrato");
  if (squadraId) qInfortuni = qInfortuni.eq("squadra_id", squadraId);

  let qPartiteFuture = supabase
    .from("partite")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)
    .gte("data_partita", oggi);
  if (squadraId) qPartiteFuture = qPartiteFuture.eq("squadra_id", squadraId);

  let qAcwr = supabase
    .from("catapult_acwr")
    .select("giocatore_id, data, acwr_ewma, giocatori:giocatore_id (nome, cognome)")
    .eq("club_id", clubId)
    .gte("data", isoGiorniFa(42))
    .order("data", { ascending: true });
  if (squadraId) qAcwr = qAcwr.eq("squadra_id", squadraId);

  const [tesseratiRes, infortuniRes, partiteFutureRes, acwrRes, presenze, partite, allenamenti] =
    await Promise.all([
      qTesserati,
      qInfortuni,
      qPartiteFuture,
      qAcwr,
      caricaPresenzeGiornaliere(supabase, { clubId, squadraId, dataDa: da8Settimane }).catch(
        (error) => {
          console.error("Dashboard: presenze", error);
          return [];
        }
      ),
      getUpcomingPartite(1),
      getUpcomingAllenamenti(4),
    ]);

  /* Presenze per settimana (ultime 8) */
  const perSettimana = new Map<string, { presenti: number; totale: number }>();
  for (const p of presenze) {
    const chiave = lunedi(p.data);
    const v = perSettimana.get(chiave) ?? { presenti: 0, totale: 0 };
    v.totale += 1;
    if (isPresente(p.stato)) v.presenti += 1;
    perSettimana.set(chiave, v);
  }
  const settimane: SettimanaPresenze[] = Array.from(perSettimana.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8)
    .map(([inizio, v]) => ({
      inizio,
      etichetta: etichettaSettimana(inizio),
      presenti: v.presenti,
      totale: v.totale,
      percentuale: v.totale ? Math.round((v.presenti / v.totale) * 100) : 0,
    }));
  const totP = settimane.reduce((s, w) => s + w.presenti, 0);
  const totT = settimane.reduce((s, w) => s + w.totale, 0);
  const presenzaMedia = totT ? Math.round((totP / totT) * 100) : null;

  /* ACWR: media di squadra per giorno + ultimo valore per giocatore */
  type RigaAcwr = {
    giocatore_id: string;
    data: string;
    acwr_ewma: number | null;
    giocatori: { nome: string | null; cognome: string | null } | { nome: string | null; cognome: string | null }[] | null;
  };
  const righeAcwr = (acwrRes.data ?? []) as RigaAcwr[];
  const perGiorno = new Map<string, { somma: number; n: number }>();
  const ultimoPerGiocatore = new Map<string, RigaAcwr>();
  for (const r of righeAcwr) {
    if (r.acwr_ewma == null || !Number.isFinite(Number(r.acwr_ewma))) continue;
    const v = perGiorno.get(r.data) ?? { somma: 0, n: 0 };
    v.somma += Number(r.acwr_ewma);
    v.n += 1;
    perGiorno.set(r.data, v);
    ultimoPerGiocatore.set(r.giocatore_id, r);
  }
  const acwrSquadra: PuntoAcwr[] = Array.from(perGiorno.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-28)
    .map(([data, v]) => ({ data, valore: Math.round((v.somma / v.n) * 100) / 100 }));

  const acwrAlti: GiocatoreAcwrAlto[] = Array.from(ultimoPerGiocatore.values())
    .filter((r) => Number(r.acwr_ewma) > SOGLIA_ACWR_ALTA)
    .map((r) => {
      const g = Array.isArray(r.giocatori) ? r.giocatori[0] : r.giocatori;
      return {
        id: r.giocatore_id,
        nome: [g?.cognome, g?.nome].filter(Boolean).join(" ") || "Giocatore",
        acwr: Math.round(Number(r.acwr_ewma) * 100) / 100,
      };
    })
    .sort((a, b) => b.acwr - a.acwr);

  /* Infortuni */
  type RigaInfortunio = {
    id: string;
    giocatore_id: string;
    data_rientro: string | null;
    giocatori: { nome: string | null; cognome: string | null } | { nome: string | null; cognome: string | null }[] | null;
  };
  const infortuni = (infortuniRes.data ?? []) as RigaInfortunio[];
  const infortunatiIds = new Set(infortuni.map((i) => i.giocatore_id));
  const tesserati = tesseratiRes.count ?? 0;

  /* Prossima partita + convocazioni */
  let prossimaPartita: ProssimaPartita | null = null;
  const partita = partite[0];
  if (partita) {
    const { data: conv } = await supabase
      .from("partite_convocazioni")
      .select("convocato, titolare")
      .eq("partita_id", partita.id)
      .eq("club_id", clubId);
    const righe = (conv ?? []) as { convocato: boolean | null; titolare: boolean | null }[];
    const [casa, fuori] = partita.title.includes(" vs ")
      ? partita.title.split(" vs ")
      : [null, null];
    prossimaPartita = {
      id: partita.id,
      titolo: partita.title,
      casa,
      fuori,
      logoCasa: partita.logoCasa,
      logoFuori: partita.logoFuori,
      data: partita.date,
      ora: partita.time,
      luogo: partita.place,
      convocati: righe.filter((r) => r.convocato).length,
      titolari: righe.filter((r) => r.titolare).length,
      disponibili: Math.max(0, tesserati - infortunatiIds.size),
    };
  }

  /* Da gestire */
  const daGestire: DaGestire[] = [];
  if (prossimaPartita && prossimaPartita.convocati < POSTI_MATCHDAY) {
    const mancanti = POSTI_MATCHDAY - prossimaPartita.convocati;
    daGestire.push({
      id: "convocazioni",
      tono: "warn",
      testo: `Convocazione incompleta: ${mancanti} ${mancanti === 1 ? "posto libero" : "posti liberi"}`,
      dettaglio: `${prossimaPartita.titolo} · ${prossimaPartita.convocati}/${POSTI_MATCHDAY} convocati`,
      azione: "Completa",
      href: `/partite/${prossimaPartita.id}`,
    });
  }
  for (const g of acwrAlti.slice(0, 4)) {
    daGestire.push({
      id: `acwr-${g.id}`,
      tono: "warn",
      testo: `${g.nome}: ACWR ${g.acwr.toLocaleString("it-IT")}`,
      dettaglio: "Sopra la fascia ottimale 0,8–1,3",
      azione: "Vedi carico",
      href: `/giocatori/${g.id}`,
    });
  }
  const tra7 = isoGiorniFa(-7);
  for (const i of infortuni) {
    if (!i.data_rientro || i.data_rientro > tra7) continue;
    const g = Array.isArray(i.giocatori) ? i.giocatori[0] : i.giocatori;
    const nome = [g?.cognome, g?.nome].filter(Boolean).join(" ") || "Giocatore";
    const scaduto = i.data_rientro < oggi;
    daGestire.push({
      id: `inf-${i.id}`,
      tono: scaduto ? "danger" : "info",
      testo: scaduto ? `${nome}: rientro scaduto` : `${nome}: rientro previsto`,
      dettaglio: new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long" }).format(
        new Date(`${i.data_rientro}T12:00:00`)
      ),
      azione: "Aggiorna",
      href: `/infortuni/${i.id}`,
    });
  }

  return {
    nome: ctx.profilo.nome,
    tesserati,
    presenzaMedia,
    infortunati: infortunatiIds.size,
    partiteInProgramma: partiteFutureRes.count ?? 0,
    settimane,
    acwrSquadra,
    prossimaPartita,
    prossimiAllenamenti: allenamenti,
    daGestire,
  };
}
