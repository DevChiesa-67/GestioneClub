"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Paperclip, Pencil, Plus, Trash2, X } from "lucide-react";
import { getClientUser, supabase } from "@/lib/supabase-client";
import { AppCard } from "@/components/ui/AppCard";
import Link from "next/link";
import { comunicazioneVisibilePerProfilo } from "@/lib/comunicazioni/destinatari";
import { useToast } from "@/components/ui/Toast";
import { preparaUploadFile } from "@/app/(dashboard)/file/actions";
import { LIMITE_FILE_MB, tipoFileConsentito } from "@/lib/file-video";

type Profilo = {
  id: string;
  nome: string | null;
  cognome: string | null;
  email: string | null;
  tipo_profilo: string | null;
};

type Giocatore = {
  id: string;
  id_atleta: string | null;
  nome: string;
  cognome: string;
  squadra_id: string | null;
  squadre:
    | {
        nome: string | null;
      }[]
    | null;
};

type Comunicazione = {
  id: string;
  titolo: string;
  descrizione: string;
  destinatari_tipo: string[];
  destinatari_profili: string[] | null;
  destinatari_giocatori: string[] | null;
  created_at: string;
  created_by: string | null;
};

type Lettura = {
  comunicazione_id: string;
};

/*
 * ALLEGATI
 * =========
 * I file vivono nel bucket "file-video" (gia' privato, con le policy che
 * si aspettano il club_id come primo segmento del percorso): qui si
 * tiene solo il collegamento comunicazione → file, con il nome scelto
 * dall'utente, che nello storage andrebbe perso perche' il file diventa
 * un uuid.
 */
type Allegato = {
  id: string;
  comunicazione_id: string;
  nome: string;
  path: string;
  mime_type: string | null;
  dimensione: number | null;
};

function formattaPeso(byte: number | null) {
  if (!byte || byte <= 0) return "";

  const mega = byte / (1024 * 1024);

  if (mega >= 1) return `${mega.toFixed(1)} MB`;

  return `${Math.max(1, Math.round(byte / 1024))} KB`;
}

const categorie = [
  "Tutti",
  "Allenatori",
  "Preparatori",
  "Giocatori",
  "Medici",
  "Fisioterapisti",
  "Accompagnatori",
  "Utenti esterni",
];

function normalize(value: string | null | undefined) {
  return String(value ?? "").toLowerCase();
}

export default function ComunicazioniClient() {
  const { showToast } = useToast();

  const [userId, setUserId] = useState<string | null>(null);
  const [profiloId, setProfiloId] = useState<string | null>(null);
  const [tipoProfilo, setTipoProfilo] = useState<string | null>(null);
  const [clubId, setClubId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Comunicazione | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [titolo, setTitolo] = useState("");
  const [descrizione, setDescrizione] = useState("");
  const [destinatariTipo, setDestinatariTipo] = useState<string[]>([]);
  const [destinatariProfili, setDestinatariProfili] = useState<string[]>([]);
  const [destinatariGiocatori, setDestinatariGiocatori] = useState<string[]>([]);

  const [profili, setProfili] = useState<Profilo[]>([]);
  const [giocatori, setGiocatori] = useState<Giocatore[]>([]);
  const [comunicazioni, setComunicazioni] = useState<Comunicazione[]>([]);
  const [letture, setLetture] = useState<Lettura[]>([]);

  // Allegati di tutte le comunicazioni del club, raggruppati per id.
  const [allegati, setAllegati] = useState<Record<string, Allegato[]>>({});

  // Allegati in lavorazione dentro il modale: quelli gia' salvati (solo
  // in modifica) e quelli scelti ma non ancora caricati.
  const [allegatiEsistenti, setAllegatiEsistenti] = useState<Allegato[]>([]);
  const [fileDaCaricare, setFileDaCaricare] = useState<File[]>([]);
  const [erroreAllegati, setErroreAllegati] = useState<string | null>(null);
  const [avanzamentoUpload, setAvanzamentoUpload] = useState<string | null>(
    null
  );
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false);

  const inputAllegatiRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  /*
   * Realtime: la tab si aggiorna da sola quando arriva una nuova
   * comunicazione, quando una viene modificata o eliminata (da
   * qualunque admin, anche da un altro dispositivo), e quando una
   * lettura viene segnata altrove (es. dalla campanella in Topbar).
   */
  useEffect(() => {
    if (!clubId) return;

    const channel = supabase
      .channel(`comunicazioni-tab-${clubId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "comunicazioni",
          filter: `club_id=eq.${clubId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const nuova = payload.new as Comunicazione;

            setComunicazioni((prev) =>
              prev.some((c) => c.id === nuova.id)
                ? prev
                : [nuova, ...prev]
            );
          } else if (payload.eventType === "UPDATE") {
            const aggiornata = payload.new as Comunicazione;

            setComunicazioni((prev) =>
              prev.map((c) => (c.id === aggiornata.id ? aggiornata : c))
            );
          } else if (payload.eventType === "DELETE") {
            const eliminataId = (payload.old as { id: string }).id;

            setComunicazioni((prev) =>
              prev.filter((c) => c.id !== eliminataId)
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [clubId]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`comunicazioni-letture-tab-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "comunicazioni_letture",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const nuovaLettura = payload.new as Lettura;

          setLetture((prev) =>
            prev.some((l) => l.comunicazione_id === nuovaLettura.comunicazione_id)
              ? prev
              : [...prev, nuovaLettura]
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  async function loadInitialData() {
    setLoading(true);

    const {
      data: { user },
    } = await getClientUser();

    if (!user) {
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const { data: profilo, error: profiloError } = await supabase
      .from("profili")
      .select("id, club_id, last_club_id, tipo_profilo")
      .eq("auth_user_id", user.id)
      .single();

    if (profiloError || !profilo) {
      console.error("Errore profilo:", profiloError);
      setLoading(false);
      return;
    }

    const activeClubId = profilo.last_club_id ?? profilo.club_id?.[0];

    if (!activeClubId) {
      setLoading(false);
      return;
    }

    const admin = normalize(profilo.tipo_profilo) === "admin";

    setProfiloId(profilo.id);
    setTipoProfilo(profilo.tipo_profilo);
    setClubId(activeClubId);
    setIsAdmin(admin);

    const [profiliRes, giocatoriRes, comunicazioniRes, lettureRes] =
      await Promise.all([
        supabase
          .from("profili")
          .select("id, nome, cognome, email, tipo_profilo")
          .contains("club_id", [activeClubId])
          .order("cognome", { ascending: true }),

        supabase
          .from("giocatori")
          .select("id, id_atleta, nome, cognome, squadra_id, squadre(nome)")
          .eq("club_id", activeClubId)
          .eq("attivo", true)
          .order("cognome", { ascending: true }),

        supabase
          .from("comunicazioni")
          .select("*")
          .eq("club_id", activeClubId)
          .order("created_at", { ascending: false }),

        supabase
          .from("comunicazioni_letture")
          .select("comunicazione_id")
          .eq("user_id", user.id),
      ]);

    if (profiliRes.error) {
      console.error("Errore profili:", profiliRes.error);
    }

    if (giocatoriRes.error) {
      console.error("Errore giocatori:", giocatoriRes.error);
    }

    if (comunicazioniRes.error) {
      console.error("Errore comunicazioni:", comunicazioniRes.error);
    }

    if (lettureRes.error) {
      console.error("Errore letture:", lettureRes.error);
    }

    setProfili((profiliRes.data ?? []) as Profilo[]);
    setGiocatori((giocatoriRes.data ?? []) as Giocatore[]);
    setComunicazioni((comunicazioniRes.data ?? []) as Comunicazione[]);
    setLetture((lettureRes.data ?? []) as Lettura[]);

    /*
     * Gli allegati si leggono in una query sola per tutto il club e si
     * raggruppano qui: una query per comunicazione avrebbe significato
     * decine di richieste all'apertura della pagina.
     *
     * L'errore non blocca il resto: se la tabella non esiste ancora
     * (migrazione non eseguita) le comunicazioni si devono comunque
     * vedere, semplicemente senza allegati.
     */
    const { data: allegatiData, error: allegatiError } = await supabase
      .from("comunicazioni_allegati")
      .select("id, comunicazione_id, nome, path, mime_type, dimensione")
      .eq("club_id", activeClubId)
      .order("created_at", { ascending: true });

    if (allegatiError) {
      console.error("Errore allegati comunicazioni:", allegatiError);
    }

    setAllegati(
      ((allegatiData ?? []) as Allegato[]).reduce<Record<string, Allegato[]>>(
        (acc, allegato) => {
          const lista = acc[allegato.comunicazione_id] ?? [];
          lista.push(allegato);
          acc[allegato.comunicazione_id] = lista;

          return acc;
        },
        {}
      )
    );

    setLoading(false);
  }

  /**
   * Il bucket e' privato: il link si crea al momento del click e vale
   * un'ora. Generarli tutti al caricamento della pagina vorrebbe dire
   * una richiesta per allegato, per file che quasi nessuno aprira'.
   */
  async function apriAllegato(allegato: Allegato) {
    const { data, error } = await supabase.storage
      .from("file-video")
      .createSignedUrl(allegato.path, 60 * 60);

    if (error || !data?.signedUrl) {
      showToast({
        type: "error",
        title: "Allegato non disponibile",
        message: error?.message ?? "Impossibile aprire il file.",
      });

      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  function selezionaAllegati(elenco: FileList | null) {
    const scelti = Array.from(elenco ?? []).filter((file) => file.size > 0);

    if (scelti.length === 0) return;

    const troppoGrande = scelti.find(
      (file) => file.size > LIMITE_FILE_MB * 1024 * 1024
    );

    if (troppoGrande) {
      setErroreAllegati(
        `"${troppoGrande.name}" supera il limite di ${LIMITE_FILE_MB} MB per file.`
      );
      return;
    }

    const nonValido = scelti.find((file) => !tipoFileConsentito(file.type));

    if (nonValido) {
      setErroreAllegati(
        `Formato non supportato per "${nonValido.name}". Puoi allegare PDF, immagini o video.`
      );
      return;
    }

    setErroreAllegati(null);
    setFileDaCaricare((prima) => [...prima, ...scelti]);

    // Azzerare l'input permette di riselezionare lo stesso file dopo
    // averlo tolto dall'elenco.
    if (inputAllegatiRef.current) inputAllegatiRef.current.value = "";
  }

  function rimuoviFileDaCaricare(indice: number) {
    setFileDaCaricare((prima) => prima.filter((_, i) => i !== indice));
  }

  /** Elimina un allegato gia' salvato: prima il file, poi la riga. */
  async function eliminaAllegato(allegato: Allegato) {
    if (!isAdmin) return;

    if (!window.confirm(`Eliminare l'allegato "${allegato.nome}"?`)) return;

    await supabase.storage.from("file-video").remove([allegato.path]);

    const { error } = await supabase
      .from("comunicazioni_allegati")
      .delete()
      .eq("id", allegato.id);

    if (error) {
      setErroreAllegati(error.message);
      return;
    }

    setAllegatiEsistenti((prima) =>
      prima.filter((item) => item.id !== allegato.id)
    );

    setAllegati((prima) => ({
      ...prima,
      [allegato.comunicazione_id]: (
        prima[allegato.comunicazione_id] ?? []
      ).filter((item) => item.id !== allegato.id),
    }));
  }

  /**
   * Carica su Storage i file scelti e registra le righe in
   * comunicazioni_allegati. Il file NON passa dal server: come nella
   * pagina File, si chiede un signed upload URL e si carica direttamente
   * su Supabase, perche' su Vercel una richiesta al server si ferma a
   * ~4,5 MB.
   */
  async function caricaAllegati(comunicazioneId: string) {
    if (fileDaCaricare.length === 0) return;

    const righe: {
      comunicazione_id: string;
      club_id: string;
      nome: string;
      path: string;
      mime_type: string;
      dimensione: number;
      created_by: string | null;
    }[] = [];

    for (const [indice, file] of fileDaCaricare.entries()) {
      setAvanzamentoUpload(
        `Caricamento allegato ${indice + 1} di ${fileDaCaricare.length}...`
      );

      const preparazione = await preparaUploadFile({
        nome: file.name,
        tipoMime: file.type,
        dimensione: file.size,
      });

      if (!preparazione.ok) throw new Error(preparazione.message);

      const { error: uploadError } = await supabase.storage
        .from("file-video")
        .uploadToSignedUrl(preparazione.path, preparazione.token, file, {
          contentType: file.type,
        });

      if (uploadError) throw new Error(`${file.name}: ${uploadError.message}`);

      righe.push({
        comunicazione_id: comunicazioneId,
        club_id: clubId as string,
        nome: file.name,
        path: preparazione.path,
        mime_type: file.type,
        dimensione: file.size,
        created_by: profiloId,
      });
    }

    const { error } = await supabase
      .from("comunicazioni_allegati")
      .insert(righe);

    if (error) throw new Error(error.message);
  }

  const lettureIds = useMemo(
    () => new Set(letture.map((l) => l.comunicazione_id)),
    [letture]
  );

  /*
   * Una comunicazione è visibile solo se destinata a "Tutti", alla
   * categoria del proprio tipo_profilo, o specificamente al proprio
   * profilo. L'admin vede sempre tutto per poter gestire l'elenco.
   */
  const comunicazioniVisibili = useMemo(() => {
    if (!profiloId) return [];

    const giocatoreId =
      giocatori.find((giocatore) => giocatore.id_atleta === profiloId)?.id ??
      null;

    return comunicazioni.filter((comunicazione) =>
      comunicazioneVisibilePerProfilo(comunicazione, {
        id: profiloId,
        tipoProfilo,
        giocatoreId,
      })
    );
  }, [comunicazioni, profiloId, tipoProfilo, giocatori]);

  const categoriaSingola =
    destinatariTipo.length === 1 && destinatariTipo[0] !== "Tutti";

  const personeDisponibili = useMemo(() => {
    if (!categoriaSingola) return [];

    const categoria = destinatariTipo[0];

    if (categoria === "Giocatori") {
      return giocatori.map((g) => ({
        id: g.id,
        label: `${g.cognome} ${g.nome}${
          g.squadre?.[0]?.nome ? ` - ${g.squadre[0].nome}` : ""
        }`,
        type: "giocatore" as const,
      }));
    }

    return profili
      .filter((p) => {
        const tipo = normalize(p.tipo_profilo);

        if (categoria === "Allenatori") return tipo === "allenatore";
        if (categoria === "Preparatori") return tipo === "preparatore";
        if (categoria === "Medici") return tipo === "medico";
        if (categoria === "Fisioterapisti") return tipo === "fisioterapista";
        if (categoria === "Accompagnatori") return tipo === "accompagnatore";
        if (categoria === "Utenti esterni") return tipo === "utente_esterno";

        return false;
      })
      .map((p) => ({
        id: p.id,
        label:
          `${p.cognome ?? ""} ${p.nome ?? ""}`.trim() ||
          p.email ||
          "Senza nome",
        type: "profilo" as const,
      }));
  }, [categoriaSingola, destinatariTipo, profili, giocatori]);

  function toggleCategoria(categoria: string) {
    setDestinatariTipo((prev) => {
      if (categoria === "Tutti") {
        return prev.includes("Tutti") ? [] : ["Tutti"];
      }

      const withoutTutti = prev.filter((c) => c !== "Tutti");

      if (withoutTutti.includes(categoria)) {
        return withoutTutti.filter((c) => c !== categoria);
      }

      return [...withoutTutti, categoria];
    });

    setDestinatariProfili([]);
    setDestinatariGiocatori([]);
  }

  function togglePersona(id: string, type: "profilo" | "giocatore") {
    if (type === "profilo") {
      setDestinatariProfili((prev) =>
        prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id]
      );
    } else {
      setDestinatariGiocatori((prev) =>
        prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id]
      );
    }
  }

  function resetForm() {
    setEditing(null);
    setTitolo("");
    setDescrizione("");
    setDestinatariTipo([]);
    setDestinatariProfili([]);
    setDestinatariGiocatori([]);
    setAllegatiEsistenti([]);
    setFileDaCaricare([]);
    setErroreAllegati(null);
    setAvanzamentoUpload(null);
  }

  function openCreate() {
    resetForm();
    setOpen(true);
  }

  function openEdit(comunicazione: Comunicazione) {
    const profiliCollegatiAiGiocatori = new Set(
      giocatori
        .map((giocatore) => giocatore.id_atleta)
        .filter((id): id is string => Boolean(id))
    );

    setEditing(comunicazione);
    setTitolo(comunicazione.titolo);
    setDescrizione(comunicazione.descrizione);
    setDestinatariTipo(comunicazione.destinatari_tipo ?? []);
    // I profili derivati dai giocatori vengono ricostruiti al salvataggio:
    // non devono entrare nello stato delle persone staff selezionate,
    // altrimenti resterebbero destinatari dopo aver deselezionato l'atleta.
    setDestinatariProfili(
      (comunicazione.destinatari_profili ?? []).filter(
        (id) => !profiliCollegatiAiGiocatori.has(id)
      )
    );
    setDestinatariGiocatori(comunicazione.destinatari_giocatori ?? []);
    setAllegatiEsistenti(allegati[comunicazione.id] ?? []);
    setFileDaCaricare([]);
    setErroreAllegati(null);
    setAvanzamentoUpload(null);
    setOpen(true);
  }

  async function salvaComunicazione() {
    if (!clubId || !userId || !profiloId || !titolo.trim() || !descrizione.trim()) {
      return;
    }

    if (!isAdmin) {
      console.error("Solo l'amministratore può creare o modificare comunicazioni.");
      return;
    }

    const profiliDeiGiocatoriSelezionati = giocatori
      .filter(
        (giocatore) =>
          destinatariGiocatori.includes(giocatore.id) &&
          Boolean(giocatore.id_atleta)
      )
      .map((giocatore) => giocatore.id_atleta as string);

    if (
      destinatariGiocatori.length > 0 &&
      profiliDeiGiocatoriSelezionati.length !== destinatariGiocatori.length
    ) {
      showToast({
        type: "error",
        title: "Destinatario senza accesso",
        message:
          "Uno dei giocatori selezionati non ha ancora un profilo di accesso collegato.",
      });
      return;
    }

    /*
     * La visibilita' e le notifiche lavorano sui profili di accesso. Quando
     * l'admin sceglie uno o piu' giocatori, salviamo quindi sia gli ID degli
     * atleti (utili alla UI) sia i rispettivi profili. Senza questa conversione
     * destinatari_profili restava vuoto e il filtro ricadeva sulla categoria
     * "Giocatori", mostrando il messaggio a tutta la rosa.
     */
    const profiliDestinatariEffettivi = Array.from(
      new Set([...destinatariProfili, ...profiliDeiGiocatoriSelezionati])
    );

    const payload = {
      club_id: clubId,
      titolo: titolo.trim(),
      descrizione: descrizione.trim(),
      destinatari_tipo: destinatariTipo,
      destinatari_profili: profiliDestinatariEffettivi,
      destinatari_giocatori: destinatariGiocatori,
      updated_at: new Date().toISOString(),
    };

    setSalvataggioInCorso(true);
    setErroreAllegati(null);

    if (editing) {
      const { error } = await supabase
        .from("comunicazioni")
        .update(payload)
        .eq("id", editing.id);

      if (error) {
        console.error("Errore modifica comunicazione:", error);
        setSalvataggioInCorso(false);
        return;
      }

      /*
       * Gli allegati si caricano DOPO il salvataggio della
       * comunicazione: servono il suo id per collegarli, e un upload
       * andato storto non deve lasciare in giro file orfani.
       */
      try {
        await caricaAllegati(editing.id);
      } catch (errore) {
        setErroreAllegati(
          errore instanceof Error
            ? errore.message
            : "Impossibile caricare gli allegati."
        );
        setAvanzamentoUpload(null);
        setSalvataggioInCorso(false);
        return;
      }
    } else {
      const { data: creata, error } = await supabase
        .from("comunicazioni")
        .insert({ ...payload, created_by: profiloId })
        .select("id")
        .single();

      if (error) {
        console.error("Errore creazione comunicazione:", error);
        setSalvataggioInCorso(false);
        return;
      }

      if (creata?.id) {
        try {
          await caricaAllegati(creata.id);
        } catch (errore) {
          setErroreAllegati(
            errore instanceof Error
              ? errore.message
              : "Comunicazione creata, ma il caricamento degli allegati e' fallito."
          );
          setAvanzamentoUpload(null);
          setSalvataggioInCorso(false);
          await loadInitialData();
          return;
        }
      }

      // Invia notifiche in-app + push ai destinatari, senza bloccare la UI.
      if (creata?.id) {
        fetch("/api/push/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comunicazione_id: creata.id }),
        })
          .then(async (res) => {
            const result = await res.json().catch(() => null);

            if (!res.ok || !result?.success) {
              showToast({
                type: "error",
                title: "Notifiche push non inviate",
                message:
                  result?.message ||
                  "Errore durante l'invio delle notifiche push.",
              });

              return;
            }

            const { destinatari = 0, dispositivi = 0, sent = 0, failed = 0 } =
              result;

            if (dispositivi === 0) {
              showToast({
                type: "info",
                title: "Comunicazione pubblicata",
                message: `Notifica in-app creata per ${destinatari} destinatari. Nessun dispositivo con notifiche push attive: chi deve riceverle deve prima aprire il gestionale e concedere il permesso "Notifiche" quando richiesto.`,
              });

              return;
            }

            showToast({
              type: failed > 0 ? "error" : "success",
              title: "Comunicazione pubblicata",
              message: `Push inviata a ${sent} dispositivi su ${dispositivi}${
                failed > 0 ? ` (${failed} falliti)` : ""
              }.`,
            });
          })
          .catch((err) => {
            console.error("Errore invio notifiche comunicazione:", err);

            showToast({
              type: "error",
              title: "Notifiche push non inviate",
              message: "Errore di rete durante l'invio delle notifiche push.",
            });
          });
      }
    }

    setAvanzamentoUpload(null);
    setSalvataggioInCorso(false);
    setOpen(false);
    resetForm();
    await loadInitialData();
  }

  async function eliminaComunicazione(comunicazioneId: string) {
    if (!isAdmin) {
      console.error("Solo l'amministratore può eliminare le comunicazioni.");
      return;
    }

    const conferma = window.confirm(
      "Sei sicuro di voler eliminare questa comunicazione? L'azione non può essere annullata."
    );

    if (!conferma) return;

    setDeletingId(comunicazioneId);

    /*
     * I file degli allegati vanno tolti a mano dallo Storage: la riga
     * della tabella sparisce da sola (ON DELETE CASCADE), il file no, e
     * resterebbe a occupare spazio per sempre.
     */
    const allegatiDaRimuovere = allegati[comunicazioneId] ?? [];

    if (allegatiDaRimuovere.length > 0) {
      await supabase.storage
        .from("file-video")
        .remove(allegatiDaRimuovere.map((allegato) => allegato.path));
    }

    // Rimuove prima le letture collegate, così l'eliminazione della
    // comunicazione non fallisce per eventuali vincoli di chiave esterna.
    const { error: lettureError } = await supabase
      .from("comunicazioni_letture")
      .delete()
      .eq("comunicazione_id", comunicazioneId);

    if (lettureError) {
      console.error("Errore eliminazione letture comunicazione:", lettureError);
      setDeletingId(null);
      return;
    }

    const { error } = await supabase
      .from("comunicazioni")
      .delete()
      .eq("id", comunicazioneId);

    if (error) {
      console.error("Errore eliminazione comunicazione:", error);
      setDeletingId(null);
      return;
    }

    setComunicazioni((prev) =>
      prev.filter((comunicazione) => comunicazione.id !== comunicazioneId)
    );
    setDeletingId(null);
  }

  async function segnaComeLetta(comunicazioneId: string) {
  if (!userId) {
    console.error("Lettura impossibile: userId mancante");
    return;
  }

  const { data, error } = await supabase
    .from("comunicazioni_letture")
    .upsert(
      {
        comunicazione_id: comunicazioneId,
        user_id: userId,
      },
      {
        onConflict: "comunicazione_id,user_id",
        ignoreDuplicates: true,
      }
    )
    .select("comunicazione_id");

  if (error) {
    console.error("ERRORE SUPABASE LETTURA");
    console.error("message:", error.message);
    console.error("code:", error.code);
    console.error("details:", error.details);
    console.error("hint:", error.hint);
    console.error("data:", data);
    return;
  }

  setLetture((prev) => {
    const giaPresente = prev.some(
      (lettura) => lettura.comunicazione_id === comunicazioneId
    );

    if (giaPresente) {
      return prev;
    }

    return [
      ...prev,
      {
        comunicazione_id: comunicazioneId,
      },
    ];
  });
}

  if (loading) {
    return (
      <AppCard>
        <p className="text-sm text-zinc-400 sm:text-base">
          Caricamento comunicazioni...
        </p>
      </AppCard>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* AZIONE PRINCIPALE */}
      {isAdmin && (
        <div className="flex w-full justify-stretch sm:justify-end">
          <button
            type="button"
            onClick={openCreate}
            className="
              inline-flex min-h-11 w-full items-center justify-center
              gap-2 rounded-xl bg-red-700 px-4 py-2.5
              text-sm font-medium text-white
              transition-colors hover:bg-red-800
              sm:w-auto sm:py-2
            "
          >
            <Plus size={18} className="shrink-0" />
            <span>Crea Comunicazione</span>
          </button>
        </div>
      )}

      {/* ELENCO COMUNICAZIONI */}
      <div className="space-y-2.5 sm:space-y-3">
        {comunicazioniVisibili.length === 0 ? (
          <AppCard>
            <p className="text-sm text-zinc-400 sm:text-base">
              Nessuna comunicazione presente.
            </p>
          </AppCard>
        ) : (
          comunicazioniVisibili.map((comunicazione) => {
            const letta = lettureIds.has(comunicazione.id);

            return (
              <Link
                key={comunicazione.id}
                href={`/comunicazioni/${comunicazione.id}`}
                className="block min-w-0"
              >
                <AppCard>
                  <div className="min-w-0">
                    {/* HEADER CARD MOBILE */}
                    <div className="flex min-w-0 items-start gap-2 sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <div
                          className="
                            flex min-w-0 flex-col items-start gap-2
                            sm:flex-row sm:flex-wrap sm:items-center
                          "
                        >
                          <h3
                            className="
                              w-full min-w-0 break-words
                              text-base font-semibold leading-snug text-white
                              sm:w-auto sm:text-lg
                            "
                          >
                            {comunicazione.titolo}
                          </h3>

                          <span
                            className={`
                              inline-flex shrink-0 rounded-full
                              px-2.5 py-1 text-[11px] font-medium
                              sm:px-3 sm:text-xs
                              ${
                                letta
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-yellow-500/15 text-yellow-300"
                              }
                            `}
                          >
                            {letta ? "Letta" : "Non letta"}
                          </span>
                        </div>
                      </div>

                      {/* MODIFICA + ELIMINA */}
                      {isAdmin && (
                        <div className="-mr-1 -mt-1 flex shrink-0 items-center gap-1 sm:mr-0 sm:mt-0">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              openEdit(comunicazione);
                            }}
                            className="
                              inline-flex h-10 w-10
                              shrink-0 items-center justify-center
                              rounded-lg text-zinc-400
                              transition-colors
                              hover:bg-zinc-800 hover:text-white
                              sm:h-auto sm:w-auto sm:p-2
                            "
                            title="Modifica comunicazione"
                            aria-label="Modifica comunicazione"
                          >
                            <Pencil size={18} />
                          </button>

                          <button
                            type="button"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              eliminaComunicazione(comunicazione.id);
                            }}
                            disabled={deletingId === comunicazione.id}
                            className="
                              inline-flex h-10 w-10
                              shrink-0 items-center justify-center
                              rounded-lg text-zinc-400
                              transition-colors
                              hover:bg-red-500/10 hover:text-red-400
                              disabled:cursor-not-allowed disabled:opacity-50
                              sm:h-auto sm:w-auto sm:p-2
                            "
                            title="Elimina comunicazione"
                            aria-label="Elimina comunicazione"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* DESCRIZIONE */}
                    <p
                      className="
                        mt-3 whitespace-pre-line break-words
                        text-sm leading-6 text-zinc-300
                        [display:-webkit-box]
                        [-webkit-box-orient:vertical]
                        [-webkit-line-clamp:4]
                        overflow-hidden
                        sm:[display:block]
                        sm:overflow-visible
                      "
                    >
                      {comunicazione.descrizione}
                    </p>

                    {/* ALLEGATI */}
                    {(allegati[comunicazione.id]?.length ?? 0) > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {allegati[comunicazione.id].map((allegato) => (
                          <button
                            key={allegato.id}
                            type="button"
                            onClick={(event) => {
                              // La card e' un Link: senza questo, aprire
                              // l'allegato porterebbe anche al dettaglio.
                              event.preventDefault();
                              event.stopPropagation();
                              apriAllegato(allegato);
                            }}
                            className="
                              inline-flex max-w-full items-center gap-2
                              rounded-full border border-zinc-800 bg-zinc-900
                              px-3 py-1.5 text-xs text-zinc-300
                              transition-colors hover:border-zinc-600 hover:text-white
                            "
                          >
                            <Paperclip size={14} className="shrink-0" />
                            <span className="truncate">{allegato.nome}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* DESTINATARI */}
                    {comunicazione.destinatari_tipo?.length > 0 && (
                      <div
                        className="
                          mt-3 flex max-w-full gap-2
                          overflow-x-auto pb-1
                          [scrollbar-width:none]
                          [&::-webkit-scrollbar]:hidden
                          sm:flex-wrap sm:overflow-visible sm:pb-0
                        "
                      >
                        {comunicazione.destinatari_tipo.map((tipo) => (
                          <span
                            key={tipo}
                            className="
                              inline-flex shrink-0 rounded-full
                              bg-zinc-800 px-2.5 py-1
                              text-[11px] text-zinc-300
                              sm:px-3 sm:text-xs
                            "
                          >
                            {tipo}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* AZIONE LETTURA */}
                    {!letta && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          segnaComeLetta(comunicazione.id);
                        }}
                        className="
                          mt-4 inline-flex min-h-10 w-full
                          items-center justify-center
                          rounded-lg border border-zinc-700
                          px-3 py-2 text-xs font-medium text-zinc-300
                          transition-colors hover:bg-zinc-800
                          sm:min-h-0 sm:w-auto sm:py-1.5
                        "
                      >
                        Segna come letta
                      </button>
                    )}
                  </div>
                </AppCard>
              </Link>
            );
          })
        )}
      </div>

      {/* MODALE CREA / MODIFICA */}
      {open && (
        <div
          className="
            fixed inset-0 z-50
            flex items-end justify-center
            bg-black/70
            sm:items-center sm:p-4
          "
        >
          <div
            className="
              flex max-h-[100dvh] w-full flex-col
              rounded-t-2xl border border-zinc-800
              bg-zinc-950 shadow-xl
              sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl
            "
          >
            {/* HEADER MODALE */}
            <div
              className="
                flex shrink-0 items-center justify-between
                border-b border-zinc-800
                px-4 py-3.5
                sm:border-b-0 sm:px-5 sm:pb-0 sm:pt-5
              "
            >
              <h2
                className="
                  min-w-0 pr-3
                  text-lg font-semibold text-white
                  sm:text-xl
                "
              >
                {editing
                  ? "Modifica comunicazione"
                  : "Crea comunicazione"}
              </h2>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  resetForm();
                }}
                className="
                  inline-flex h-10 w-10 shrink-0
                  items-center justify-center
                  rounded-lg text-zinc-400
                  hover:bg-zinc-800 hover:text-white
                "
                aria-label="Chiudi"
              >
                <X size={20} />
              </button>
            </div>

            {/* CONTENUTO SCROLLABILE */}
            <div
              className="
                min-h-0 flex-1 overflow-y-auto
                overscroll-contain px-4 py-4
                sm:px-5 sm:py-5
              "
            >
              <div className="space-y-4 sm:space-y-5">
                {/* TITOLO */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-300">
                    Titolo
                  </label>

                  <input
                    value={titolo}
                    onChange={(e) => setTitolo(e.target.value)}
                    className="
                      min-h-11 w-full rounded-xl
                      border border-zinc-800 bg-zinc-900
                      px-3.5 py-2.5 text-base text-white
                      outline-none focus:border-red-700
                      sm:px-4 sm:py-2 sm:text-sm
                    "
                    placeholder="Es. Convocazione partita domenica"
                  />
                </div>

                {/* DESTINATARI */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-300">
                    Destinatari
                  </label>

                  <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
                    {categorie.map((categoria) => (
                      <button
                        key={categoria}
                        type="button"
                        onClick={() => toggleCategoria(categoria)}
                        className={`
                          min-h-11 rounded-xl border
                          px-2 py-2.5
                          text-xs font-medium
                          transition-colors
                          sm:px-3 sm:py-3 sm:text-sm
                          ${
                            destinatariTipo.includes(categoria)
                              ? "border-red-700 bg-red-700/20 text-red-300"
                              : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                          }
                        `}
                      >
                        {categoria}
                      </button>
                    ))}
                  </div>
                </div>

                {/* PERSONE */}
                {categoriaSingola && (
                  <div>
                    <label className="mb-2 block text-sm font-medium text-zinc-300">
                      Seleziona persone
                    </label>

                    <div
                      className="
                        max-h-48 overflow-y-auto
                        rounded-xl border border-zinc-800
                        bg-zinc-900 p-1.5
                        sm:max-h-52 sm:p-2
                      "
                    >
                      {personeDisponibili.length === 0 ? (
                        <p className="px-2 py-3 text-sm text-zinc-500">
                          Nessuna persona trovata per questa categoria.
                        </p>
                      ) : (
                        personeDisponibili.map((persona) => {
                          const selected =
                            persona.type === "profilo"
                              ? destinatariProfili.includes(persona.id)
                              : destinatariGiocatori.includes(persona.id);

                          return (
                            <label
                              key={`${persona.type}-${persona.id}`}
                              className="
                                flex min-h-11 cursor-pointer
                                items-center gap-3 rounded-lg
                                px-2.5 py-2
                                text-sm text-zinc-300
                                hover:bg-zinc-800
                                sm:px-3
                              "
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() =>
                                  togglePersona(
                                    persona.id,
                                    persona.type
                                  )
                                }
                                className="h-4 w-4 shrink-0"
                              />

                              <span className="min-w-0 break-words">
                                {persona.label}
                              </span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* DESCRIZIONE */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-300">
                    Descrizione
                  </label>

                  <textarea
                    value={descrizione}
                    onChange={(e) => setDescrizione(e.target.value)}
                    rows={6}
                    className="
                      w-full resize-none rounded-xl
                      border border-zinc-800 bg-zinc-900
                      px-3.5 py-3
                      text-base leading-6 text-white
                      outline-none focus:border-red-700
                      sm:px-4 sm:py-2 sm:text-sm
                    "
                    placeholder="Scrivi il testo della comunicazione..."
                  />
                </div>

                {/* ALLEGATI */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-300">
                    Allegati
                  </label>

                  <div className="space-y-2">
                    {allegatiEsistenti.map((allegato) => (
                      <div
                        key={allegato.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => apriAllegato(allegato)}
                          className="flex min-w-0 items-center gap-2 text-left"
                        >
                          <Paperclip
                            size={16}
                            className="shrink-0 text-zinc-500"
                          />
                          <span className="truncate text-sm text-white underline-offset-2 hover:underline">
                            {allegato.nome}
                          </span>
                          <span className="shrink-0 text-xs text-zinc-500">
                            {formattaPeso(allegato.dimensione)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => eliminaAllegato(allegato)}
                          className="shrink-0 rounded-lg p-2 text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-400"
                          title="Elimina allegato"
                          aria-label={`Elimina ${allegato.nome}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}

                    {fileDaCaricare.map((file, indice) => (
                      <div
                        key={`${file.name}-${indice}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/60 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Paperclip
                            size={16}
                            className="shrink-0 text-zinc-500"
                          />
                          <span className="truncate text-sm text-zinc-300">
                            {file.name}
                          </span>
                          <span className="shrink-0 text-xs text-zinc-500">
                            {formattaPeso(file.size)} · da caricare
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => rimuoviFileDaCaricare(indice)}
                          className="shrink-0 rounded-lg p-2 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-white"
                          title="Togli dall'elenco"
                          aria-label={`Togli ${file.name}`}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <input
                    ref={inputAllegatiRef}
                    type="file"
                    multiple
                    accept="application/pdf,image/*,video/*"
                    onChange={(e) => selezionaAllegati(e.target.files)}
                    className="
                      mt-3 w-full text-sm text-zinc-400
                      file:mr-3 file:rounded-lg file:border-0
                      file:bg-zinc-800 file:px-4 file:py-2
                      file:text-sm file:font-medium file:text-white
                    "
                  />

                  <p className="mt-2 text-xs text-zinc-500">
                    PDF, immagini o video, massimo {LIMITE_FILE_MB} MB per
                    file. I file vengono caricati al salvataggio.
                  </p>

                  {erroreAllegati && (
                    <p className="mt-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                      {erroreAllegati}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* FOOTER FISSO MOBILE */}
            <div
              className="
                shrink-0 border-t border-zinc-800
                bg-zinc-950
                px-4 pb-[max(1rem,env(safe-area-inset-bottom))]
                pt-3
                sm:px-5 sm:pb-5
              "
            >
              <div
                className="
                  grid grid-cols-2 gap-2
                  sm:flex sm:justify-end sm:gap-3
                "
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    resetForm();
                  }}
                  className="
                    min-h-11 rounded-xl
                    border border-zinc-700
                    px-3 py-2.5
                    text-sm text-zinc-300
                    hover:bg-zinc-800
                    sm:px-4 sm:py-2
                  "
                >
                  Annulla
                </button>

                <button
                  type="button"
                  onClick={salvaComunicazione}
                  disabled={
                    salvataggioInCorso ||
                    !titolo.trim() ||
                    !descrizione.trim() ||
                    destinatariTipo.length === 0
                  }
                  className="
                    min-h-11 rounded-xl
                    bg-red-700 px-3 py-2.5
                    text-sm font-medium text-white
                    hover:bg-red-800
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                    sm:px-4 sm:py-2
                  "
                >
                  {salvataggioInCorso ? (
                    <span className="inline-flex items-center justify-center gap-2">
                      <Loader2 size={16} className="animate-spin" />
                      {avanzamentoUpload ?? "Salvataggio..."}
                    </span>
                  ) : editing ? (
                    "Salva modifiche"
                  ) : (
                    "Crea comunicazione"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
