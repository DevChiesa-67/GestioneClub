import { createClient } from "@/lib/supabase-server";
import { getCachedAuthUser } from "@/lib/app-context/server";
import ProgrammazioneClient from "@/components/allenamenti/ProgrammazioneClient";

export default async function ProgrammazionePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await getCachedAuthUser();

  if (!user) {
    throw new Error("Utente non autenticato");
  }

  const { data: profilo } = await supabase
    .from("profili")
    .select("id,tipo_profilo,last_club_id,last_squadra_id")
    .eq("auth_user_id", user.id)
    .single();

  if (!profilo?.last_club_id) {
    throw new Error("Nessun club attivo selezionato");
  }

  const isAdmin = String(profilo.tipo_profilo ?? "").toLowerCase() === "admin";

  let programmazioniQuery = supabase
  .from("programmazioni")
  .select(`
    id,
    titolo,
    stagione,
    descrizione,
    data_inizio,
    data_fine,
    programmazione_fasi (
      id,
      nome,
      colore,
      data_inizio,
      data_fine,
      obiettivo,
      ordine,
      programmazione_settimane (
        id,
        numero_settimana,
        data_inizio,
        data_fine,
        focus_settimana,
        obiettivo_settimana,
        note,
        data_seduta,
        focus_tecnico,
        intensita,
        rpe_target,
        focus_avanti,
        focus_trequarti
      )
    )
  `)
  .eq("club_id", profilo.last_club_id)
  .order("data_inizio", { ascending: false });

  if (profilo.last_squadra_id) {
    /*
     * Mostriamo sia le programmazioni della squadra attiva sia quelle
     * create senza squadra specifica (squadra_id null, es. macrocicli
     * validi per tutto il club). Un .eq() secco escluderebbe queste
     * ultime, facendole sparire dalla vista non appena l'utente ha
     * una squadra attiva selezionata.
     */
    programmazioniQuery = programmazioniQuery.or(
      `squadra_id.eq.${profilo.last_squadra_id},squadra_id.is.null`
    );
  }

  const [{ data: club }, { data: programmazioni, error: programmazioniError }] =
    await Promise.all([
      supabase
        .from("club")
        .select("id,nome,colore_flag")
        .eq("id", profilo.last_club_id)
        .single(),
      programmazioniQuery,
    ]);

  if (programmazioniError) {
    throw new Error(
      `Errore nel caricamento delle programmazioni: ${programmazioniError.message}`
    );
  }

  return (
    <ProgrammazioneClient
      club={club}
      profilo={profilo}
      programmazioni={programmazioni ?? []}
      isAdmin={isAdmin}
    />
  );
}