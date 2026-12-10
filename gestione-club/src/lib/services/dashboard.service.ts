
import { getAppContext, getSupabaseServer } from "@/lib/app-context/server";
import { comunicazioneVisibilePerProfilo } from "@/lib/comunicazioni/destinatari";
import { creaSupabaseAdminOpzionale } from "@/lib/supabase-admin";
import {
  aggregaPresenzePerGiorno,
  caricaPresenzeGiornaliere,
} from "@/lib/presenze/presenze-giornaliere";



async function getSelectedContext() {
  // Contesto condiviso e memoizzato per richiesta (un solo getUser).
  const [supabase, ctx] = await Promise.all([getSupabaseServer(), getAppContext()]);
  return {
    supabase,
    clubId: ctx?.club?.id ?? null,
    squadraId: ctx?.squadra?.id ?? null,
  };
}


type SquadraPartitaJoin = {
  nome: string | null;
  logo_path: string | null;
};

function firstJoin<T>(
  value: T | T[] | null | undefined
): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

async function getLogoSignedUrl(
  supabase: Awaited<ReturnType<typeof getSupabaseServer>>,
  logoPath: string | null | undefined
) {
  if (!logoPath) return null;

  if (
    logoPath.startsWith("http://") ||
    logoPath.startsWith("https://")
  ) {
    return logoPath;
  }

  const cleanPath = logoPath
    .trim()
    .replace(/^\/+/, "")
    .replace(/^loghi-squadre\//, "");

  // I loghi squadra vanno mostrati a tutti, non solo all'admin: se le
  // policy dello storage bucket "loghi-squadre" limitano la lettura,
  // usiamo un client service-role (bypassa RLS) per generare comunque lo
  // signed URL. Se le variabili service role non sono configurate,
  // ripieghiamo sul client legato alla sessione (comportamento precedente).
  const clientAdmin = creaSupabaseAdminOpzionale();
  const clientStorage = clientAdmin ?? supabase;

  const { data, error } = await clientStorage.storage
    .from("loghi-squadre")
    .createSignedUrl(cleanPath, 60 * 60);

  if (error) {
    /*
     * Il messaggio dice anche CON QUALE client il tentativo e' fallito.
     * Senza questa distinzione il sintomo (loghi assenti in produzione,
     * presenti in locale) non porta da nessuna parte: sono due cause
     * diverse che vanno risolte in due modi diversi.
     */
    console.error(
      clientAdmin
        ? `Errore signed URL logo squadra "${cleanPath}" (client service role): ${error.message}. Il file probabilmente non esiste nel bucket "loghi-squadre".`
        : `Errore signed URL logo squadra "${cleanPath}" (client utente, service role NON configurato): ${error.message}. Imposta SUPABASE_SECRET_KEY o SUPABASE_SERVICE_ROLE_KEY tra le variabili d'ambiente, oppure esegui abilita-lettura-loghi-squadre.sql per permettere la lettura del bucket agli utenti del club.`
    );

    return null;
  }

  return data.signedUrl;
}

export async function getUpcomingAllenamenti(limit = 4) {
  const { supabase, clubId, squadraId } = await getSelectedContext();

  if (!clubId) {
    return [];
  }

  const today = new Date().toISOString().slice(0, 10);

  let allenamentiQuery = supabase
    .from("allenamenti")
    .select(`
      id,
      titolo,
      data_allenamento,
      ora_inizio,
      ora_fine,
      luogo,
      club_id,
      squadra_id
    `)
    .gte("data_allenamento", today)
    .eq("club_id", clubId)
    .order("data_allenamento", {
      ascending: true,
    })
    .order("ora_inizio", {
      ascending: true,
    })
    .limit(limit);

  if (squadraId) {
    allenamentiQuery = allenamentiQuery.eq("squadra_id", squadraId);
  }

  const { data: allenamenti, error: allenamentiError } =
    await allenamentiQuery;

  if (allenamentiError) {
    console.error(
      "Errore caricamento allenamenti dashboard:",
      allenamentiError
    );
  }

  return (allenamenti ?? []).map((allenamento) => ({
    id: allenamento.id,
    type: "Allenamento" as const,
    title: allenamento.titolo,
    date: allenamento.data_allenamento,
    time: `${allenamento.ora_inizio?.slice(0, 5) ?? ""}${
      allenamento.ora_fine ? ` - ${allenamento.ora_fine.slice(0, 5)}` : ""
    }`,
    place: allenamento.luogo ?? "Campo",
    logoCasa: null as string | null,
    logoFuori: null as string | null,
  }));
}

export async function getUpcomingPartite(limit = 4) {
  const { supabase, clubId, squadraId } = await getSelectedContext();

  if (!clubId) {
    return [];
  }

  const today = new Date().toISOString().slice(0, 10);

  let partiteQuery = supabase
    .from("partite")
    .select(`
      id,
      avversario,
      data_partita,
      ora_partita,
      luogo,
      casa_fuori,
      squadra_casa:squadre_partite!partite_squadra_casa_id_fkey (
        nome,
        logo_path
      ),
      squadra_fuori:squadre_partite!partite_squadra_fuori_id_fkey (
        nome,
        logo_path
      )
    `)
    .eq("club_id", clubId)
    // Una partita e' futura in base alla data, non allo stato: il salvataggio
    // di punteggio o convocazioni puo' cambiare stato_partita anche quando
    // l'incontro deve ancora disputarsi, quindi qui non va filtrato.
    .gte("data_partita", today)
    .order("data_partita", {
      ascending: true,
    })
    .order("ora_partita", {
      ascending: true,
    })
    .limit(limit);

  if (squadraId) {
    partiteQuery = partiteQuery.eq("squadra_id", squadraId);
  }

  const { data: partite, error: partiteError } = await partiteQuery;

  if (partiteError) {
    console.error(
      "Errore caricamento partite dashboard:",
      partiteError
    );
  }

  return Promise.all(
    (partite ?? []).map(async (partita) => {
      const squadraCasa = firstJoin(
        partita.squadra_casa as
          | SquadraPartitaJoin
          | SquadraPartitaJoin[]
          | null
      );

      const squadraFuori = firstJoin(
        partita.squadra_fuori as
          | SquadraPartitaJoin
          | SquadraPartitaJoin[]
          | null
      );

      return {
        id: partita.id,
        type: "Partita" as const,
        title:
          squadraCasa?.nome && squadraFuori?.nome
            ? `${squadraCasa.nome} vs ${squadraFuori.nome}`
            : `Partita vs ${partita.avversario ?? "avversario"}`,
        date: partita.data_partita,
        time: partita.ora_partita?.slice(0, 5) ?? "",
        place: partita.luogo ?? "Campo",
        logoCasa: await getLogoSignedUrl(supabase, squadraCasa?.logo_path),
        logoFuori: await getLogoSignedUrl(supabase, squadraFuori?.logo_path),
      };
    })
  );
}



export async function getRecentCommunications() {
  const [supabase, ctx] = await Promise.all([getSupabaseServer(), getAppContext()]);
  if (!ctx?.club) return [];
  const profilo = {
    id: ctx.profilo.id,
    tipo_profilo: ctx.profilo.tipoProfilo,
    last_club_id: ctx.club.id,
  };

  const { data, error } = await supabase
    .from("comunicazioni")
    .select(`
      id,
      titolo,
      descrizione,
      destinatari_tipo,
      destinatari_profili,
      destinatari_giocatori,
      created_at,
      club_id
    `)
    .eq("club_id", profilo.last_club_id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error(
      "Errore caricamento comunicazioni dashboard:",
      JSON.stringify(error, null, 2)
    );

    return [];
  }

  const { data: giocatoreCollegato } =
    String(profilo.tipo_profilo ?? "").toLowerCase() === "giocatore"
      ? await supabase
          .from("giocatori")
          .select("id")
          .eq("club_id", profilo.last_club_id)
          .eq("id_atleta", profilo.id)
          .maybeSingle()
      : { data: null };

  const visibili = (data ?? []).filter((comunicazione) =>
    comunicazioneVisibilePerProfilo(comunicazione, {
      id: profilo.id,
      tipoProfilo: profilo.tipo_profilo,
      giocatoreId: giocatoreCollegato?.id ?? null,
    })
  );

  return visibili.slice(0, 5);
}





export type DashboardAttendancePoint = {
  data: string;
  presenti: number;
  totale: number;
  percentuale: number;
};

/*
 * Andamento delle presenze, mostrato nella dashboard al posto dell'ACWR
 * medio squadra: percentuale di giocatori presenti per ciascuna GIORNATA
 * di allenamento degli ultimi 60 giorni, limitata alle ultime 10 per
 * leggibilità del grafico. I tipi e la lista degli stati "presente"
 * vivono ora in src/lib/presenze/presenze-giornaliere.ts.
 */
export async function getDashboardAttendanceData(): Promise<DashboardAttendancePoint[]> {
  const [supabase, ctx] = await Promise.all([getSupabaseServer(), getAppContext()]);
  if (!ctx?.club) return [];
  const profilo = { last_club_id: ctx.club.id, last_squadra_id: ctx.squadra?.id ?? null };

  const sixtyDaysAgo = new Date();
  sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
  const startDate = sixtyDaysAgo.toISOString().slice(0, 10);

  /*
   * Presenze per giornata (una riga per giocatore/giorno, assenze dedotte
   * dalla rosa attiva): prima si contava una riga per seduta, quindi nelle
   * giornate con doppia seduta ogni giocatore pesava due volte.
   */
  const presenze = await caricaPresenzeGiornaliere(supabase, {
    clubId: profilo.last_club_id,
    squadraId: profilo.last_squadra_id ?? null,
    dataDa: startDate,
  });

  return aggregaPresenzePerGiorno(presenze).slice(-10);
}
