// src/app/(dashboard)/misurazioni/page.tsx

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase-server";
import { getCachedAuthUser } from "@/lib/app-context/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import MisurazioniAdminClient from "@/components/misurazioni/MisurazioniAdminClient";
import MisurazioniGiocatoreClient from "@/components/misurazioni/MisurazioniGiocatoreClient";

export type GiocatoreMisurazioni = {
  id: string;
  id_atleta: string | null;
  nome: string;
  cognome: string;
  foto_url: string | null;
  squadra_id: string | null;
};

export type MisurazioneAntropometrica = {
  id: string;
  giocatore_id: string;
  data_misurazione: string;
  peso_kg: number | null;
  altezza_cm: number | null;
  bmi: number | null;
  massa_grassa_percentuale: number | null;
  massa_magra_kg: number | null;
  circonferenza_vita_cm: number | null;
  note: string | null;
  created_at: string;
  giocatore: {
    id: string;
    id_atleta: string | null;
    nome: string;
    cognome: string;
    foto_url: string | null;
  } | null;
};

export type MisurazioneBenessere = {
  id: string;
  data_compilazione: string;
  tipo_compilazione: "campo" | "palestra" | "mattino";
  seduta: string | null;
  rpe: number | null;
  minutaggio_lavoro: number | null;
  fastidio: "no" | "leggero" | "preoccupante" | null;
  fastidio_dettaglio: string | null;
  sonno: number | null;
  stanchezza: number | null;
  indolenzimento: number | null;
  stress: number | null;
  created_at: string;
};

export type MisurazioneBenessereAdmin = MisurazioneBenessere & {
  giocatore_id: string;
  giocatore: {
    id: string;
    id_atleta: string | null;
    nome: string;
    cognome: string;
    foto_url: string | null;
  } | null;
};

type PageProps = {
  /*
   * "rpe=1" arriva dal pulsante "+" sulla card RPE della dashboard:
   * apre la pagina con il modulo già posizionato sulla scala RPE.
   */
  searchParams: Promise<{ rpe?: string }>;
};

export default async function MisurazioniPage({ searchParams }: PageProps) {
  const { rpe } = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await getCachedAuthUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: profilo, error: profiloError } = await supabase
    .from("profili")
    .select("id, tipo_profilo, last_club_id, last_squadra_id")
    .eq("auth_user_id", user.id)
    .single();

  if (profiloError || !profilo) {
    return (
      <div className="p-4 sm:p-6">
        <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          Profilo non trovato.
        </div>
      </div>
    );
  }

  if (!profilo.last_club_id) {
    return (
      <div className="p-4 sm:p-6">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-sm text-zinc-400">
          Seleziona prima un club.
        </div>
      </div>
    );
  }

  const { data: club } = await supabase
    .from("club")
    .select("id, nome, colore_flag")
    .eq("id", profilo.last_club_id)
    .single();

  const coloreClub = club?.colore_flag || "#2563eb";
  const tipoProfilo = String(profilo.tipo_profilo || "").toLowerCase();
  const isAdmin = tipoProfilo === "admin";

  /*
   * Chi vede le misurazioni di TUTTA la rosa.
   *
   * Prima era una lista di ruoli scritta qui dentro ("admin" e basta), e
   * ogni ruolo nuovo (preparatore, medico, fisioterapista, direttore
   * tecnico...) finiva sul messaggio "Non hai i permessi" anche con la
   * riga giusta in permessi_pagine_tipo_profilo e le policy RLS a posto.
   * Ora la decisione la prende quella tabella, cioe' la pagina "Utenti e
   * permessi": aggiungere un ruolo non richiede piu' di toccare il
   * codice. L'admin resta sempre autorizzato, come ovunque nel
   * gestionale, e il giocatore ha la sua vista personale piu' sotto.
   */
  let puoVedereTutteLeMisurazioni = isAdmin;

  if (!isAdmin && tipoProfilo !== "giocatore") {
    const { data: permesso, error: permessoError } = await supabase
      .from("permessi_pagine_tipo_profilo")
      .select("can_view")
      .eq("club_id", profilo.last_club_id)
      .eq("tipo_profilo", profilo.tipo_profilo)
      .eq("pagina_key", "misurazioni")
      .maybeSingle();

    if (permessoError) {
      console.error(
        "Errore verifica permesso pagina misurazioni:",
        permessoError,
      );
    }

    puoVedereTutteLeMisurazioni = Boolean(permesso?.can_view);
  }

  /*
   * STAFF (admin + ruoli abilitati in Utenti e permessi)
   */
  if (puoVedereTutteLeMisurazioni) {
    let giocatoriQuery = supabase
      .from("giocatori")
      .select("id, id_atleta, nome, cognome, foto_url, squadra_id")
      .eq("club_id", profilo.last_club_id)
      .eq("attivo", true)
      .order("cognome", { ascending: true })
      .order("nome", { ascending: true });

    let misurazioniQuery = supabase
      .from("misurazioni_antropometriche")
      .select(`
        id,
        giocatore_id,
        data_misurazione,
        peso_kg,
        altezza_cm,
        bmi,
        massa_grassa_percentuale,
        massa_magra_kg,
        circonferenza_vita_cm,
        note,
        created_at,
        giocatore:giocatori (
          id,
          id_atleta,
          nome,
          cognome,
          foto_url
        )
      `)
      .eq("club_id", profilo.last_club_id)
      .order("data_misurazione", { ascending: false })
      .order("created_at", { ascending: false });

    // Il profilo è già stato verificato come admin. La lettura server-side
    // evita che una policy RLS pensata per il self-report dei giocatori
    // nasconda silenziosamente tutte le compilazioni allo staff amministrativo.
    let benessereQuery = supabaseAdmin
      .from("misurazioni_benessere")
      .select(`
        id,
        giocatore_id,
        data_compilazione,
        tipo_compilazione,
        seduta,
        rpe,
        minutaggio_lavoro,
        fastidio,
        fastidio_dettaglio,
        sonno,
        stanchezza,
        indolenzimento,
        stress,
        created_at,
        giocatore:giocatori (
          id,
          id_atleta,
          nome,
          cognome,
          foto_url
        )
      `)
      .eq("club_id", profilo.last_club_id)
      .order("data_compilazione", { ascending: false })
      .order("created_at", { ascending: false });

    if (profilo.last_squadra_id) {
      giocatoriQuery = giocatoriQuery.eq(
        "squadra_id",
        profilo.last_squadra_id,
      );

      misurazioniQuery = misurazioniQuery.eq(
        "squadra_id",
        profilo.last_squadra_id,
      );

      benessereQuery = benessereQuery.eq(
        "squadra_id",
        profilo.last_squadra_id,
      );
    }

    const [
      { data: giocatori, error: giocatoriError },
      { data: misurazioni, error: misurazioniError },
      { data: benessere, error: benessereError },
    ] = await Promise.all([giocatoriQuery, misurazioniQuery, benessereQuery]);

    if (giocatoriError || misurazioniError || benessereError) {
      console.error("Errore caricamento misurazioni admin", {
        giocatoriError,
        misurazioniError,
        benessereError,
      });
    }

    return (
      <MisurazioniAdminClient
        coloreClub={coloreClub}
        nomeClub={club?.nome || "Club"}
        giocatori={(giocatori || []) as GiocatoreMisurazioni[]}
        misurazioni={
          (misurazioni || []) as unknown as MisurazioneAntropometrica[]
        }
        benessere={
          (benessere || []) as unknown as MisurazioneBenessereAdmin[]
        }
        /*
         * Solo l'admin scrive: le policy RLS rifiuterebbero comunque
         * insert/update/delete degli altri ruoli, tanto vale non
         * mostrare pulsanti che darebbero soltanto un errore.
         */
        soloLettura={!isAdmin}
      />
    );
  }

  /*
   * GIOCATORE
   */
  if (tipoProfilo === "giocatore") {
    let giocatoreQuery = supabase
      .from("giocatori")
      .select(
        "id, id_atleta, nome, cognome, foto_url, club_id, squadra_id",
      )
      .eq("id_atleta", profilo.id)
      .eq("club_id", profilo.last_club_id);

    if (profilo.last_squadra_id) {
      giocatoreQuery = giocatoreQuery.eq(
        "squadra_id",
        profilo.last_squadra_id,
      );
    }

    const { data: giocatore, error: giocatoreError } =
      await giocatoreQuery.maybeSingle();

    if (giocatoreError) {
      console.error(
        "Errore caricamento giocatore:",
        giocatoreError,
      );
    }

    if (!giocatore) {
      return (
        <div className="p-4 sm:p-6">
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-200">
            Il tuo profilo non è ancora collegato a un giocatore della
            squadra attiva.
          </div>
        </div>
      );
    }

    const [
      { data: antropometria, error: antropometriaError },
      { data: benessere, error: benessereError },
    ] = await Promise.all([
      supabase
        .from("misurazioni_antropometriche")
        .select(`
          id,
          giocatore_id,
          data_misurazione,
          peso_kg,
          altezza_cm,
          bmi,
          massa_grassa_percentuale,
          massa_magra_kg,
          circonferenza_vita_cm,
          note,
          created_at
        `)
        .eq("club_id", profilo.last_club_id)
        .eq("giocatore_id", giocatore.id)
        .order("data_misurazione", { ascending: false }),

      supabase
        .from("misurazioni_benessere")
        .select(`
          id,
          data_compilazione,
          tipo_compilazione,
          seduta,
          rpe,
          minutaggio_lavoro,
          fastidio,
          fastidio_dettaglio,
          sonno,
          stanchezza,
          indolenzimento,
          stress,
          created_at
        `)
        .eq("club_id", profilo.last_club_id)
        .eq("giocatore_id", giocatore.id)
        .order("data_compilazione", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    if (antropometriaError) {
      console.error("Errore caricamento antropometria giocatore:", {
        message: antropometriaError.message,
        code: antropometriaError.code,
        details: antropometriaError.details,
        hint: antropometriaError.hint,
      });
    }

    if (benessereError) {
      console.error("Errore caricamento benessere giocatore:", {
        message: benessereError.message,
        code: benessereError.code,
        details: benessereError.details,
        hint: benessereError.hint,
      });
    }

    const antropometriaNormalizzata =
      (antropometria || []).map((misurazione) => ({
        ...misurazione,
        giocatore: {
          id: giocatore.id,
          id_atleta: giocatore.id_atleta,
          nome: giocatore.nome,
          cognome: giocatore.cognome,
          foto_url: giocatore.foto_url,
        },
      })) as MisurazioneAntropometrica[];

    return (
      <MisurazioniGiocatoreClient
        coloreClub={coloreClub}
        giocatore={{
          id: giocatore.id,
          id_atleta: giocatore.id_atleta,
          nome: giocatore.nome,
          cognome: giocatore.cognome,
          foto_url: giocatore.foto_url,
          squadra_id: giocatore.squadra_id,
        }}
        antropometria={antropometriaNormalizzata}
        benessere={(benessere || []) as MisurazioneBenessere[]}
        apriRpeSubito={rpe === "1"}
      />
    );
  }

  return (
    <div className="p-4 sm:p-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-sm text-zinc-400">
        Non hai i permessi per visualizzare questa pagina.
      </div>
    </div>
  );
}
