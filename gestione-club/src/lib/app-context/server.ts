// src/lib/app-context/server.ts
//
// Caricamento del contesto applicativo lato server.
//
// getAppContext() e' avvolta in React cache(): nella stessa richiesta il
// layout, le pagine e i componenti server che la chiamano condividono UN
// solo getUser() e UNA sola lettura di profili/club/squadre/permessi.
// Prima ogni componente della dashboard ripeteva getUser + profili + club
// per conto suo.

import { cache } from "react";

import { createClient } from "@/lib/supabase-server";
import {
  DEFAULT_CLUB_COLOR,
  type AppClub,
  type AppContextData,
  type AppSquadra,
} from "./types";

type ClubRow = {
  id: string;
  nome: string | null;
  slug?: string | null;
  logo_url?: string | null;
  colore_primario?: string | null;
  colore_flag?: string | null;
  stagione?: string | null;
  stagione_corrente?: string | null;
};

function mapClub(row: ClubRow): AppClub {
  const colore =
    row.colore_primario?.trim() || row.colore_flag?.trim() || DEFAULT_CLUB_COLOR;

  return {
    id: row.id,
    nome: row.nome ?? "Club",
    slug: row.slug ?? null,
    logoUrl: row.logo_url?.trim() || null,
    colore,
    stagione: row.stagione_corrente ?? row.stagione ?? null,
  };
}

export const getSupabaseServer = cache(createClient);

/** Utente validato con Supabase Auth: una sola chiamata per richiesta. */
export const getServerUser = cache(async () => {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;
  return user;
});

/** Legge il "sub" dal token di sessione senza chiamate di rete. */
function idUtenteDalToken(token: string | undefined | null): string | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof json.sub === "string" ? json.sub : null;
  } catch {
    return null;
  }
}

const SELECT_PROFILO =
  "id,nome,cognome,email,tipo_profilo,club_id,last_club_id,last_squadra_id";

/*
 * Caricamento in DUE giri di rete paralleli invece di quattro in fila:
 *  1. getUser() (validazione) ‖ profilo (letto con l'id del token di sessione)
 *  2. club ‖ squadre ‖ permessi ‖ giocatore collegato (sull'ultimo club/
 *     squadra salvati nel profilo; si ricaricano solo se non più validi).
 * Il profilo letto al giro 1 viene usato solo se getUser() conferma lo
 * stesso utente: la sicurezza resta quella di prima (RLS + getUser).
 */
export const getAppContext = cache(
  async (): Promise<AppContextData | null> => {
    const supabase = await getSupabaseServer();

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const idDaToken = idUtenteDalToken(session?.access_token);

    const caricaProfilo = (authUserId: string) =>
      supabase.from("profili").select(SELECT_PROFILO).eq("auth_user_id", authUserId).single();

    const [user, profiloAnticipato] = await Promise.all([
      getServerUser(),
      idDaToken ? caricaProfilo(idDaToken) : Promise.resolve(null),
    ]);

    if (!user) return null;

    const { data: profilo, error: profiloError } =
      profiloAnticipato && idDaToken === user.id
        ? profiloAnticipato
        : await caricaProfilo(user.id);

    if (profiloError || !profilo) {
      console.error("Contesto app: profilo non trovato", profiloError);
      return null;
    }

    const tipoProfilo =
      String(profilo.tipo_profilo ?? "").trim().toLowerCase() || null;
    const isAdmin = tipoProfilo === "admin";
    const isGiocatore = tipoProfilo === "giocatore";

    /*
     * Club accessibili. select("*") rende il codice indipendente dalla
     * presenza della colonna colore_primario: se manca si usa colore_flag.
     */
    let clubsQuery = supabase
      .from("club")
      .select("*")
      .eq("attivo", true)
      .order("created_at", { ascending: true });

    if (!isAdmin) {
      const ids: string[] = Array.isArray(profilo.club_id) ? [...profilo.club_id] : [];
      if (profilo.last_club_id && !ids.includes(profilo.last_club_id)) {
        ids.push(profilo.last_club_id);
      }
      clubsQuery = clubsQuery.in(
        "id",
        ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]
      );
    }

    const caricaSquadre = (clubId: string) =>
      supabase
        .from("squadre")
        .select("id,nome,categoria,stagione")
        .eq("club_id", clubId)
        .order("nome", { ascending: true });

    const caricaPermessi = (clubId: string) =>
      isAdmin || !tipoProfilo
        ? Promise.resolve({ data: null })
        : supabase
            .from("permessi_pagine_tipo_profilo")
            .select("pagina_key")
            .eq("club_id", clubId)
            .eq("tipo_profilo", tipoProfilo)
            .eq("can_view", true);

    const caricaGiocatore = (clubId: string, squadraId: string | null) => {
      if (!isGiocatore) return Promise.resolve({ data: null });
      let query = supabase
        .from("giocatori")
        .select("id")
        .eq("club_id", clubId)
        .eq("id_atleta", profilo.id);
      if (squadraId) query = query.eq("squadra_id", squadraId);
      return query.limit(1).maybeSingle();
    };

    const ultimoClub: string | null = profilo.last_club_id ?? null;

    const [clubsRes, squadreAnticipate, permessiAnticipati, giocatoreAnticipato] =
      await Promise.all([
        clubsQuery,
        ultimoClub ? caricaSquadre(ultimoClub) : Promise.resolve(null),
        ultimoClub ? caricaPermessi(ultimoClub) : Promise.resolve(null),
        ultimoClub ? caricaGiocatore(ultimoClub, profilo.last_squadra_id ?? null) : Promise.resolve(null),
      ]);

    const clubs = ((clubsRes.data ?? []) as ClubRow[]).map(mapClub);
    const club =
      clubs.find((item) => item.id === profilo.last_club_id) ?? clubs[0] ?? null;

    let squadre: AppSquadra[] = [];
    let permessi: string[] | null = isAdmin ? null : [];
    let giocatoreId: string | null = null;

    if (club) {
      const stessoClub = club.id === ultimoClub;
      const [squadreRes, permessiRes] = stessoClub
        ? [squadreAnticipate!, permessiAnticipati!]
        : await Promise.all([caricaSquadre(club.id), caricaPermessi(club.id)]);

      squadre = (squadreRes.data ?? []) as AppSquadra[];
      if (!isAdmin) {
        permessi = ((permessiRes.data ?? []) as { pagina_key: string }[]).map(
          (row) => row.pagina_key
        );
      }
    }

    const squadra =
      squadre.find((item) => item.id === profilo.last_squadra_id) ??
      squadre[0] ??
      null;

    if (isGiocatore && club) {
      const stessaScelta =
        club.id === ultimoClub && (squadra?.id ?? null) === (profilo.last_squadra_id ?? null);
      const res = stessaScelta
        ? giocatoreAnticipato
        : await caricaGiocatore(club.id, squadra?.id ?? null);
      giocatoreId = (res?.data as { id: string } | null)?.id ?? null;
    }

    /*
     * Allinea profili.last_club_id / last_squadra_id se puntano a un club
     * o una squadra non più validi (prima lo facevano Topbar e
     * ClubSwitcher, ognuno con le proprie query).
     */
    const clubIdCorretto = club?.id ?? null;
    const squadraIdCorretta = squadra?.id ?? null;

    if (
      profilo.last_club_id !== clubIdCorretto ||
      profilo.last_squadra_id !== squadraIdCorretta
    ) {
      const { error } = await supabase
        .from("profili")
        .update({
          last_club_id: clubIdCorretto,
          last_squadra_id: squadraIdCorretta,
          updated_at: new Date().toISOString(),
        })
        .eq("auth_user_id", user.id);

      if (error) console.error("Contesto app: allineamento profilo", error);
    }

    return {
      userId: user.id,
      profilo: {
        id: profilo.id,
        authUserId: user.id,
        nome: profilo.nome ?? null,
        cognome: profilo.cognome ?? null,
        email: profilo.email ?? user.email ?? null,
        tipoProfilo,
        lastClubId: clubIdCorretto,
        lastSquadraId: squadraIdCorretta,
      },
      clubs,
      club,
      squadre,
      squadra,
      isAdmin,
      isGiocatore,
      giocatoreId,
      permessi,
    };
  }
);

/**
 * Stessa forma di supabase.auth.getUser(), ma memoizzata per richiesta:
 * layout, pagina e componenti server condividono una sola chiamata a
 * auth/v1/user.
 */
export const getCachedAuthUser = cache(async () => {
  const supabase = await getSupabaseServer();
  return supabase.auth.getUser();
});

/**
 * Profilo nella stessa forma della riga "profili" (snake_case), ricavato
 * dal contesto già caricato nel layout: le pagine server che leggevano di
 * nuovo il profilo non fanno più quella query.
 */
export async function getProfiloContesto() {
  const ctx = await getAppContext();
  if (!ctx) {
    return { data: null, error: { message: "Profilo non trovato" } } as const;
  }
  return {
    data: {
      id: ctx.profilo.id,
      auth_user_id: ctx.profilo.authUserId,
      nome: ctx.profilo.nome,
      cognome: ctx.profilo.cognome,
      email: ctx.profilo.email,
      tipo_profilo: ctx.profilo.tipoProfilo,
      last_club_id: ctx.profilo.lastClubId,
      last_squadra_id: ctx.profilo.lastSquadraId,
    },
    error: null,
  } as const;
}
