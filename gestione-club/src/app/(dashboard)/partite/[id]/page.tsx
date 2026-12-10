import { createClient } from "@/lib/supabase-server";
import { getCachedAuthUser } from "@/lib/app-context/server";
import { AppCard } from "@/components/ui/AppCard";
import PartitaEditorClient from "@/components/partite/PartitaEditorClient";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function PartitaDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await getCachedAuthUser();

  if (!user) {
    return <AppCard>Accesso non autorizzato.</AppCard>;
  }

  const { data: profilo } = await supabase
    .from("profili")
    .select("id,tipo_profilo,last_club_id,last_squadra_id")
    .eq("auth_user_id", user.id)
    .single();

  if (!profilo?.last_club_id) {
    return <AppCard>Nessun club attivo selezionato.</AppCard>;
  }

  const isAdmin = String(profilo.tipo_profilo || "").toLowerCase() === "admin";
  let canViewConvocazioni = isAdmin;

  if (!isAdmin) {
    const { data: permessoConvocazioni, error: permessoConvocazioniError } =
      await supabase
        .from("permessi_pagine_tipo_profilo")
        .select("can_view")
        .eq("club_id", profilo.last_club_id)
        .eq("tipo_profilo", String(profilo.tipo_profilo ?? "").toLowerCase())
        .eq("pagina_key", "convocazioni")
        .maybeSingle();

    if (permessoConvocazioniError) {
      console.error(
        "Errore verifica accesso convocazioni partita:",
        permessoConvocazioniError
      );
    }

    canViewConvocazioni =
      !permessoConvocazioniError && permessoConvocazioni?.can_view === true;
  }

  /*
   * Tutte le query seguenti dipendono solo dal profilo (club/squadra) e
   * dall'id della partita, non l'una dall'altra: vengono lanciate in
   * parallelo per ridurre drasticamente il tempo di caricamento della
   * pagina (prima erano in sequenza, una dopo l'altra).
   */
  let giocatoriQuery = supabase
    .from("giocatori")
    .select(
      "id,nome,cognome,ruolo_1,ruolo_2,reparto,foto_url,data_nascita,attivo"
    )
    .eq("club_id", profilo.last_club_id)
    .eq("attivo", true)
    .order("cognome", { ascending: true });

  if (profilo.last_squadra_id) {
    giocatoriQuery = giocatoriQuery.eq("squadra_id", profilo.last_squadra_id);
  }

  const [
    { data: club },
    { data: partita, error: partitaError },
    { data: statistiche },
    { data: giocatori },
    { data: squadreDisponibili },
  ] = await Promise.all([
    supabase
      .from("club")
      .select("id,nome,colore_flag,color_flag,colore")
      .eq("id", profilo.last_club_id)
      .single(),
    supabase
      .from("partite")
      .select(
        `
        id,
        club_id,
        squadra_id,
        avversario,
        data_partita,
        ora_partita,
        luogo,
        casa_fuori,
        risultato,
        tipo_partita,
        note,
        stato_partita,
        punti_fatti,
        punti_subiti,
        squadra_casa_id,
        squadra_fuori_id,
        squadre:squadra_id (
          nome
        ),
        squadra_casa:squadre_partite!partite_squadra_casa_id_fkey (
          id,
          nome,
          abbreviazione,
          logo_path
        ),
        squadra_fuori:squadre_partite!partite_squadra_fuori_id_fkey (
          id,
          nome,
          abbreviazione,
          logo_path
        )
      `
      )
      .eq("id", id)
      .eq("club_id", profilo.last_club_id)
      .single(),
    /*
     * L'accesso alla pagina e al club e' gia' stato autorizzato sopra. Le
     * statistiche vengono lette lato server con il service client per evitare
     * che una policy RLS SELECT non allineata a quella di scrittura le nasconda
     * dopo il refresh. I filtri partita + club impediscono letture fuori scope.
     */
    supabase
      .from("partite_statistiche")
      .select("*")
      .eq("partita_id", id)
      .eq("club_id", profilo.last_club_id)
      .maybeSingle(),
    giocatoriQuery,
    supabase
      .from("squadre_partite")
      .select("id,nome,abbreviazione,logo_path")
      .eq("club_id", profilo.last_club_id)
      .order("nome", { ascending: true }),
  ]);

  const coloreClub =
    club?.colore_flag || club?.color_flag || club?.colore || "#d71920";

  if (partitaError || !partita) {
    return <AppCard>Partita non trovata.</AppCard>;
  }

  const { data: convocazioni } = canViewConvocazioni
    ? await supabase
        .from("partite_convocazioni")
        .select(
          `
          id,
          partita_id,
          giocatore_id,
          convocato,
          titolare,
          capitano,
          vicecapitano,
          posizione,
          numero_maglia,
          ordine,
          ruolo_panchina,
          note,
          giocatori:giocatore_id (
            id,
            nome,
            cognome
          )
        `
        )
        .eq("partita_id", id)
        .eq("club_id", profilo.last_club_id)
        .order("ordine", { ascending: true })
        .order("numero_maglia", { ascending: true })
    : { data: [] };

  /*
   * La query principale filtra per squadra interna + attivo = true.
   * Se un giocatore non è ancora stato assegnato a una squadra interna,
   * il filtro per squadra lo escluderebbe: in quel caso ripieghiamo su
   * tutti i giocatori attivi del club.
   */
  let giocatoriEffettivi = giocatori ?? [];

  if (giocatoriEffettivi.length === 0 && profilo.last_squadra_id) {
    const { data: soloAttivi } = await supabase
      .from("giocatori")
      .select(
        "id,nome,cognome,ruolo_1,ruolo_2,reparto,foto_url,data_nascita,attivo"
      )
      .eq("club_id", profilo.last_club_id)
      .eq("attivo", true)
      .order("cognome", { ascending: true });

    giocatoriEffettivi = soloAttivi ?? [];
  }

  /*
   * Stato dei giocatori per i controlli prima della pubblicazione:
   * infortuni aperti e ultimo ACWR (sola lettura).
   */
  const idsGiocatori = giocatoriEffettivi.map((g) => g.id);
  const statoGiocatori: Record<string, { infortunato: boolean; acwr: number | null }> = {};

  if (canViewConvocazioni && idsGiocatori.length > 0) {
    const daAcwr = new Date();
    daAcwr.setDate(daAcwr.getDate() - 14);

    const [infortuniRes, acwrRes] = await Promise.all([
      supabase
        .from("infortuni")
        .select("giocatore_id")
        .eq("club_id", profilo.last_club_id)
        .neq("stato", "rientrato")
        .in("giocatore_id", idsGiocatori),
      supabase
        .from("catapult_acwr")
        .select("giocatore_id, data, acwr_ewma")
        .eq("club_id", profilo.last_club_id)
        .in("giocatore_id", idsGiocatori)
        .gte("data", daAcwr.toISOString().slice(0, 10))
        .order("data", { ascending: true }),
    ]);

    for (const id of idsGiocatori) statoGiocatori[id] = { infortunato: false, acwr: null };
    for (const r of (infortuniRes.data ?? []) as { giocatore_id: string }[]) {
      if (statoGiocatori[r.giocatore_id]) statoGiocatori[r.giocatore_id].infortunato = true;
    }
    for (const r of (acwrRes.data ?? []) as { giocatore_id: string; acwr_ewma: number | null }[]) {
      if (statoGiocatori[r.giocatore_id] && r.acwr_ewma != null) {
        statoGiocatori[r.giocatore_id].acwr = Math.round(Number(r.acwr_ewma) * 100) / 100;
      }
    }
  }

  return (
    <PartitaEditorClient
      statoGiocatori={statoGiocatori}
      partita={partita}
      statistiche={statistiche}
      giocatori={giocatoriEffettivi}
      convocazioni={convocazioni ?? []}
      squadreDisponibili={squadreDisponibili ?? []}
      coloreClub={coloreClub}
      isAdmin={isAdmin}
      canViewConvocazioni={canViewConvocazioni}
    />
  );
}
