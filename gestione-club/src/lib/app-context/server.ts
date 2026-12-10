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

export const getAppContext = cache(
  async (): Promise<AppContextData | null> => {
    const user = await getServerUser();
    if (!user) return null;

    const supabase = await getSupabaseServer();

    const { data: profilo, error: profiloError } = await supabase
      .from("profili")
      .select(
        "id,nome,cognome,email,tipo_profilo,club_id,last_club_id,last_squadra_id"
      )
      .eq("auth_user_id", user.id)
      .single();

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
     * presenza della colonna colore_primario (aggiunta da migrazione):
     * se manca si usa colore_flag.
     */
    let clubsQuery = supabase
      .from("club")
      .select("*")
      .eq("attivo", true)
      .order("created_at", { ascending: true });

    if (!isAdmin) {
      const ids: string[] = Array.isArray(profilo.club_id)
        ? profilo.club_id
        : [];
      if (profilo.last_club_id && !ids.includes(profilo.last_club_id)) {
        ids.push(profilo.last_club_id);
      }
      clubsQuery = clubsQuery.in(
        "id",
        ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]
      );
    }

    const { data: clubRows } = await clubsQuery;
    const clubs = ((clubRows ?? []) as ClubRow[]).map(mapClub);

    const club =
      clubs.find((item) => item.id === profilo.last_club_id) ??
      clubs[0] ??
      null;

    let squadre: AppSquadra[] = [];
    let permessi: string[] | null = null;
    let giocatoreId: string | null = null;

    if (club) {
      const [squadreRes, permessiRes] = await Promise.all([
        supabase
          .from("squadre")
          .select("id,nome,categoria,stagione")
          .eq("club_id", club.id)
          .order("nome", { ascending: true }),
        isAdmin || !tipoProfilo
          ? Promise.resolve({ data: null })
          : supabase
              .from("permessi_pagine_tipo_profilo")
              .select("pagina_key")
              .eq("club_id", club.id)
              .eq("tipo_profilo", tipoProfilo)
              .eq("can_view", true),
      ]);

      squadre = (squadreRes.data ?? []) as AppSquadra[];

      if (!isAdmin) {
        permessi = ((permessiRes.data ?? []) as { pagina_key: string }[]).map(
          (row) => row.pagina_key
        );
      }
    } else if (!isAdmin) {
      permessi = [];
    }

    const squadra =
      squadre.find((item) => item.id === profilo.last_squadra_id) ??
      squadre[0] ??
      null;

    /*
     * Allinea profili.last_club_id / last_squadra_id se puntano a un club
     * o una squadra non piu' validi (prima lo facevano Topbar e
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

    if (isGiocatore && club) {
      let query = supabase
        .from("giocatori")
        .select("id")
        .eq("club_id", club.id)
        .eq("id_atleta", profilo.id);

      if (squadra) query = query.eq("squadra_id", squadra.id);

      const { data } = await query.limit(1).maybeSingle();
      giocatoreId = data?.id ?? null;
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
