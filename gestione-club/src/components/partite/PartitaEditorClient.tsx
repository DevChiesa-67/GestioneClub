"use client";

import { urlImmagine } from "@/lib/immagini";
import {
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  AlertTriangle,
  CircleDot,
  Goal,
  Layers,
  Megaphone,
  Pencil,
  Repeat,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Shirt,
  Target,
  Trash2,
  Trophy,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { ComponentType, CSSProperties, ReactNode } from "react";

import {
  eliminaPartita,
  salvaConvocazioniPartita,
  salvaStatistichePartita,
} from "@/app/(dashboard)/partite/[id]/actions";
import ModificaDettagliPartitaModal, {
  type SquadraPartitaOption,
} from "@/components/partite/ModificaDettagliPartitaModal";
import PdfPreviewModal from "@/components/allenamenti/PdfPreviewModal";
import { FormazioneRugby, type StatoGiocatore } from "@/components/partite/FormazioneRugby";
import type {
  PdfConvocazioniGenerato,
  RigaFormazionePdf,
} from "@/lib/pdf-convocazioni";
import { getClientUser, supabase } from "@/lib/supabase-client";
import { useToast } from "@/components/ui/Toast";

type PosizioneRugby =
  | "pilone_sx"
  | "tallonatore"
  | "pilone_dx"
  | "seconda_linea_sx"
  | "seconda_linea_dx"
  | "terza_linea_sx"
  | "terza_linea_dx"
  | "numero_8"
  | "mediano_mischia"
  | "mediano_apertura"
  | "ala_sx"
  | "primo_centro"
  | "secondo_centro"
  | "ala_dx"
  | "estremo"
  | "panchina";

type SquadraPartitaRel = {
  id: string;
  nome: string;
  abbreviazione: string | null;
  logo_path: string | null;
};

type Partita = {
  id: string;
  club_id: string;
  squadra_id: string | null;
  avversario: string;
  data_partita: string;
  ora_partita: string | null;
  luogo: string | null;
  casa_fuori: "casa" | "fuori" | null;
  risultato: string | null;
  tipo_partita: string | null;
  note: string | null;
  stato_partita?: string | null;
  punti_fatti?: number | null;
  punti_subiti?: number | null;
  squadra_casa_id: string | null;
  squadra_fuori_id: string | null;
  squadre: { nome: string } | { nome: string }[] | null;
  squadra_casa: SquadraPartitaRel | SquadraPartitaRel[] | null;
  squadra_fuori: SquadraPartitaRel | SquadraPartitaRel[] | null;
};

type Statistiche = {
  punti_fatti: number;
  punti_subiti: number;
  mete_fatte: number;
  mete_subite: number;
  /*
   * Queste due colonne si chiamavano calci_fatti / calci_subiti ma
   * contenevano le trasformazioni. I calci piazzati veri sono le due
   * colonne calci_piazzati_* qui sotto (vedi
   * rinomina-trasformazioni-aggiungi-calci-piazzati.sql).
   */
  trasformazioni_fatte: number;
  trasformazioni_subite: number;
  calci_piazzati_totali: number;
  calci_piazzati_fatti: number;
  ammonizioni: number;
  espulsioni: number;
  punti_incontro_vinti: number;
  punti_incontro_persi: number;
  touche_vinte: number;
  touche_perse: number;
  touche_totali: number;
  mischie_vinte: number;
  mischie_perse: number;
  mischie_totali: number;
  placcaggi_efficaci: number;
  placcaggi_non_efficaci: number;
  note: string | null;
} | null;

type Giocatore = {
  id: string;
  nome: string | null;
  cognome: string | null;
  ruolo_1: string | null;
  ruolo_2: string | null;
  reparto: string | null;
  foto_url?: string | null;
  numero_maglia?: number | null;
  data_nascita?: string | null;
  attivo: boolean;
};

type ConvocazioneDb = {
  id: string;
  partita_id: string;
  giocatore_id: string;
  convocato: boolean;
  titolare: boolean;
  capitano: boolean;
  vicecapitano: boolean;
  posizione: PosizioneRugby;
  numero_maglia: number | null;
  ordine: number | null;
  ruolo_panchina: string | null;
  note: string | null;
};

type ConvocazioneState = {
  giocatore_id: string;
  convocato: boolean;
  titolare: boolean;
  capitano: boolean;
  vicecapitano: boolean;
  posizione: PosizioneRugby;
  numero_maglia: number | null;
  ordine: number | null;
  ruolo_panchina: string | null;
  note: string | null;
};


type Props = {
  partita: Partita;
  statistiche: Statistiche;
  giocatori: Giocatore[];
  convocazioni: ConvocazioneDb[];
  squadreDisponibili: SquadraPartitaOption[];
  coloreClub: string;
  isAdmin: boolean;
  canViewConvocazioni: boolean;
  statoGiocatori?: Record<string, StatoGiocatore>;
};

const formazione: {
  posizione: PosizioneRugby;
  label: string;
  numero: number;
}[] = [
  { posizione: "pilone_sx", label: "Pilone SX", numero: 1 },
  { posizione: "tallonatore", label: "Tallonatore", numero: 2 },
  { posizione: "pilone_dx", label: "Pilone DX", numero: 3 },
  { posizione: "seconda_linea_sx", label: "2ª Linea SX", numero: 4 },
  { posizione: "seconda_linea_dx", label: "2ª Linea DX", numero: 5 },
  { posizione: "terza_linea_sx", label: "3ª Linea SX", numero: 6 },
  { posizione: "terza_linea_dx", label: "3ª Linea DX", numero: 7 },
  { posizione: "numero_8", label: "Numero 8", numero: 8 },
  { posizione: "mediano_mischia", label: "Mediano Mischia", numero: 9 },
  { posizione: "mediano_apertura", label: "Mediano Apertura", numero: 10 },
  { posizione: "ala_sx", label: "Ala SX", numero: 11 },
  { posizione: "primo_centro", label: "Primo Centro", numero: 12 },
  { posizione: "secondo_centro", label: "Secondo Centro", numero: 13 },
  { posizione: "ala_dx", label: "Ala DX", numero: 14 },
  { posizione: "estremo", label: "Estremo", numero: 15 },
];

/**
 * Posizioni desktop sul campo.
 *
 * Campo verticale:
 * - parte alta = pacchetto di mischia
 * - centro = mediani
 * - parte bassa = trequarti / estremo
 */

function nomeGiocatore(giocatore?: Giocatore | null) {
  if (!giocatore) return "Non assegnato";

  return `${giocatore.nome ?? ""} ${giocatore.cognome ?? ""}`.trim();
}

/*
 * ANNO DI NASCITA NELLE CONVOCAZIONI
 * ===================================
 * `data_nascita` arriva da Postgres come stringa ISO ("2008-04-17"):
 * i primi quattro caratteri sono l'anno, non serve costruire una Date
 * (che introdurrebbe anche problemi di fuso orario sulle date "nude").
 *
 * La soglia serve al controllo di regolamento: in una convocazione non
 * possono esserci più di MAX_ANNO_SOGLIA giocatori nati nell'anno
 * ANNO_SOGLIA. Sono due costanti proprio per poterle spostare l'anno
 * prossimo senza rileggere tutto il file.
 */
const ANNO_SOGLIA = 2008;
const MAX_ANNO_SOGLIA = 8;

function annoNascita(giocatore?: Giocatore | null) {
  if (!giocatore?.data_nascita) return null;

  const anno = Number(String(giocatore.data_nascita).slice(0, 4));

  return Number.isFinite(anno) && anno > 0 ? anno : null;
}

/**
 * Cognome prima del nome: è l'ordine con cui si legge una distinta,
 * usato solo nel PDF della formazione. A video resta "Nome Cognome".
 */
function cognomeNome(giocatore?: Giocatore | null) {
  if (!giocatore) return "Non assegnato";

  const composto = `${giocatore.cognome ?? ""} ${giocatore.nome ?? ""}`.trim();

  return composto || "Senza nome";
}

function nomeGiocatoreConAnno(giocatore?: Giocatore | null) {
  if (!giocatore) return "Non assegnato";

  const anno = annoNascita(giocatore);

  return anno
    ? `${nomeGiocatore(giocatore)} (${anno})`
    : nomeGiocatore(giocatore);
}


/**
 * Scheda giocatore (foto + nome e cognome) mostrata come tooltip dopo
 * un secondo di hover. Renderizzata in un portal su document.body: gli
 * elementi da cui parte l'hover vivono spesso dentro contenitori con
 * `transform` (le card sul campo usano -translate-x-1/2), che creerebbe
 * un containing block diverso dal viewport per un semplice
 * `position: fixed` interno, spostando il tooltip nel posto sbagliato.
 */

/**
 * Selettore giocatore con foto + nome e cognome, usato al posto di un
 * <select> nativo ovunque si debba scegliere un giocatore (titolare o
 * da aggiungere in panchina): un <option> nativo non può mostrare una
 * foto in modo affidabile cross-browser.
 *
 * L'apertura è controllata dal genitore (openId/onOpenChange) invece di
 * uno stato interno: sul campo ci sono 15 di questi selettori vicinissimi
 * tra loro, e se ognuno gestisse il proprio "aperto/chiuso" in modo
 * indipendente si potevano aprire più elenchi contemporaneamente,
 * sovrapponendosi in un groviglio illeggibile. Con lo stato in comune,
 * aprirne uno chiude sempre automaticamente quello aperto in precedenza.
 */

function normalizeRel<T>(rel: T | T[] | null): T | null {
  if (Array.isArray(rel)) {
    return rel[0] ?? null;
  }

  return rel;
}

function toNumber(value: string) {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

const TONE_CLASSES = {
  positivo:
    "border-emerald-900/50 bg-emerald-950/20 focus-within:border-emerald-500/70 focus-within:bg-emerald-950/30",
  negativo:
    "border-rose-900/50 bg-rose-950/20 focus-within:border-rose-500/70 focus-within:bg-rose-950/30",
  neutro:
    "border-zinc-800 bg-zinc-900 focus-within:border-zinc-600",
} as const;

const TONE_LABEL_CLASSES = {
  positivo: "text-emerald-400/80",
  negativo: "text-rose-400/80",
  neutro: "text-zinc-500",
} as const;

function StatInput({
  label,
  value,
  onChange,
  tone = "neutro",
  fullWidth = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  tone?: keyof typeof TONE_CLASSES;
  fullWidth?: boolean;
}) {
  return (
    <label
      className={`block min-w-0 rounded-xl border px-3 py-2 transition ${fullWidth ? "col-span-2" : ""} ${TONE_CLASSES[tone]}`}
    >
      <span
        className={`block truncate text-xs font-bold uppercase tracking-wide ${TONE_LABEL_CLASSES[tone]}`}
      >
        {label}
      </span>

      <input
        type="number"
        min={0}
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(toNumber(event.target.value))}
        className="mt-0.5 w-full min-w-0 bg-transparent text-lg font-black text-white outline-none"
      />
    </label>
  );
}

function GruppoStatistiche({
  icon: Icon,
  titolo,
  coloreClub,
  children,
}: {
  icon: ComponentType<{ className?: string; style?: CSSProperties }>;
  titolo: string;
  coloreClub: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-zinc-800/80 bg-black/20 p-3 sm:p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon className="h-4 w-4 shrink-0" style={{ color: "var(--club-ink)" }} />

        <h3 className="truncate text-xs font-bold uppercase tracking-wide text-zinc-400 sm:text-sm">
          {titolo}
        </h3>
      </div>

      <div className="grid grid-cols-2 gap-2.5">{children}</div>
    </div>
  );
}

export default function PartitaEditorClient({
  partita,
  statistiche,
  giocatori,
  convocazioni,
  squadreDisponibili,
  coloreClub,
  isAdmin,
  canViewConvocazioni,
  statoGiocatori = {},
}: Props) {
  const router = useRouter();
  const { showToast } = useToast();

  const [showAnteprima, setShowAnteprima] = useState(false);
  const [inviandoComunicazione, setInviandoComunicazione] = useState(false);

  /*
   * PDF della formazione: si tiene in stato il documento generato
   * insieme al blob url mostrato nell'iframe, così il pulsante "Scarica"
   * dell'anteprima salva esattamente lo stesso documento senza
   * rigenerarlo. Il blob url va revocato alla chiusura, altrimenti ogni
   * apertura lascia un blob appeso in memoria.
   */
  const [pdfInAnteprima, setPdfInAnteprima] = useState<
    (PdfConvocazioniGenerato & { blobUrl: string }) | null
  >(null);

  const [tab, setTab] = useState<"risultato" | "convocazioni">(
    "risultato"
  );

  useEffect(() => {
    if (!canViewConvocazioni) setTab("risultato");
  }, [canViewConvocazioni]);

  const [isPending, startTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const [openModificaDettagli, setOpenModificaDettagli] = useState(false);

  const [message, setMessage] = useState<string | null>(null);

  // Un solo id alla volta: garantisce che aprire un GiocatoreSelect
  // chiuda automaticamente quello eventualmente già aperto altrove
  // nella pagina (es. sul campo, dove le 15 card sono molto vicine).

  function handleEliminaPartita() {
    const conferma = window.confirm(
      "Eliminare definitivamente questa partita? Verranno eliminate anche statistiche e convocazioni collegate. L'operazione non è reversibile."
    );

    if (!conferma) return;

    startDeleteTransition(async () => {
      try {
        await eliminaPartita(partita.id);
        router.push("/partite");
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Errore durante l'eliminazione della partita."
        );
      }
    });
  }

  const [stats, setStats] = useState({
    punti_fatti:
      statistiche?.punti_fatti ??
      partita.punti_fatti ??
      0,

    punti_subiti:
      statistiche?.punti_subiti ??
      partita.punti_subiti ??
      0,

    mete_fatte:
      statistiche?.mete_fatte ??
      0,

    mete_subite:
      statistiche?.mete_subite ??
      0,

    trasformazioni_fatte:
      statistiche?.trasformazioni_fatte ??
      0,

    trasformazioni_subite:
      statistiche?.trasformazioni_subite ??
      0,

    calci_piazzati_totali:
      statistiche?.calci_piazzati_totali ??
      0,

    calci_piazzati_fatti:
      statistiche?.calci_piazzati_fatti ??
      0,

    ammonizioni:
      statistiche?.ammonizioni ??
      0,

    espulsioni:
      statistiche?.espulsioni ??
      0,

    punti_incontro_vinti:
      statistiche?.punti_incontro_vinti ??
      0,

    punti_incontro_persi:
      statistiche?.punti_incontro_persi ??
      0,

    touche_vinte:
      statistiche?.touche_vinte ??
      0,

    touche_perse:
      statistiche?.touche_perse ??
      0,

    touche_totali:
      statistiche?.touche_totali ??
      0,

    mischie_vinte:
      statistiche?.mischie_vinte ??
      0,

    mischie_perse:
      statistiche?.mischie_perse ??
      0,

    mischie_totali:
      statistiche?.mischie_totali ??
      0,

    placcaggi_efficaci:
      statistiche?.placcaggi_efficaci ??
      0,

    placcaggi_non_efficaci:
      statistiche?.placcaggi_non_efficaci ??
      0,

    note:
      statistiche?.note ??
      "",
  });

  const convocazioniIniziali = useMemo<ConvocazioneState[]>(() => {
  const convocazioniMap = new Map(
    convocazioni.map((convocazione) => [
      convocazione.giocatore_id,
      convocazione,
    ])
  );

  return giocatori.map((giocatore) => {
    const convocazione = convocazioniMap.get(giocatore.id);

    if (convocazione) {
      return {
        giocatore_id: convocazione.giocatore_id,
        convocato: convocazione.convocato,
        titolare: convocazione.titolare,
        capitano: convocazione.capitano,
        vicecapitano: convocazione.vicecapitano ?? false,
        posizione: convocazione.posizione,
        numero_maglia: convocazione.numero_maglia,
        ordine: convocazione.ordine,
        ruolo_panchina: convocazione.ruolo_panchina ?? null,
        note: convocazione.note,
      };
    }

    /*
     * Giocatore non ancora convocato: nessun numero preassegnato.
     * Prima ereditava il numero di maglia della rosa, che pero' vive in
     * uno spazio diverso da quello della partita: i titolari prendono
     * 1-15 dalla posizione, quindi un giocatore con il 10 in rosa messo
     * in panchina entrava in collisione con il mediano d'apertura e il
     * salvataggio falliva su partite_convocazioni_unique_numero.
     */
    return {
      giocatore_id: giocatore.id,
      convocato: false,
      titolare: false,
      capitano: false,
      vicecapitano: false,
      posizione: "panchina",
      numero_maglia: null,
      ordine: null,
      ruolo_panchina: null,
      note: null,
    };
  });
}, [convocazioni, giocatori]);

  const [convocazioniState, setConvocazioniState] =
    useState<ConvocazioneState[]>(
      convocazioniIniziali
    );

  const giocatoriMap = useMemo(() => {
    return new Map(
      giocatori.map((giocatore) => [
        giocatore.id,
        giocatore,
      ])
    );
  }, [giocatori]);

  function assegnaGiocatore(
    posizione: PosizioneRugby,
    giocatoreId: string,
    numero: number
  ) {
    setConvocazioniState((prev) =>
      prev.map((item) => {
        if (item.giocatore_id === giocatoreId) {
          return {
            ...item,
            convocato: true,
            titolare: posizione !== "panchina",
            posizione,
            numero_maglia:
              posizione === "panchina"
                ? item.numero_maglia
                : numero,
            ordine:
              posizione === "panchina"
                ? item.ordine
                : numero,
          };
        }

        if (
          item.posizione === posizione &&
          posizione !== "panchina"
        ) {
          /*
           * Il giocatore che perde il posto va in panchina SENZA numero.
           * Prima conservava il numero della maglia (es. il 10 del
           * mediano d'apertura) mentre il nuovo titolare riceveva lo
           * stesso numero: due righe con lo stesso numero nella stessa
           * partita, che al salvataggio faceva scattare il vincolo
           * partite_convocazioni_unique_numero. In panchina il numero
           * si riassegna a mano (16-99), quindi azzerarlo e' anche il
           * comportamento corretto.
           */
          return {
            ...item,
            titolare: false,
            posizione: "panchina",
            numero_maglia: null,
            ordine: null,
          };
        }

        return item;
      })
    );
  }

  function aggiornaConvocazione(
    giocatoreId: string,
    patch: Partial<ConvocazioneState>
  ) {
    setConvocazioniState((prev) =>
      prev.map((item) =>
        item.giocatore_id === giocatoreId
          ? {
              ...item,
              ...patch,
            }
          : item
      )
    );
  }

  /**
   * Ciclo capitano/vicecapitano su un giocatore: nessun flag -> Capitano
   * -> Vicecapitano -> nessun flag. Assegnare un ruolo lo toglie a chi
   * lo aveva prima (un solo capitano e un solo vicecapitano per volta).
   */
  function ciclaCapitano(giocatoreId: string) {
    setConvocazioniState((prev) => {
      const corrente = prev.find(
        (item) => item.giocatore_id === giocatoreId
      );

      if (!corrente) return prev;

      const prossimo: "nessuno" | "capitano" | "vicecapitano" =
        corrente.capitano
          ? "vicecapitano"
          : corrente.vicecapitano
          ? "nessuno"
          : "capitano";

      return prev.map((item) => {
        if (item.giocatore_id === giocatoreId) {
          return {
            ...item,
            capitano: prossimo === "capitano",
            vicecapitano: prossimo === "vicecapitano",
          };
        }

        return {
          ...item,
          capitano:
            prossimo === "capitano" ? false : item.capitano,
          vicecapitano:
            prossimo === "vicecapitano"
              ? false
              : item.vicecapitano,
        };
      });
    });
  }


  function normalizzaRuolo(value: string | null | undefined) {
  const normalizzato = value
    ?.toLowerCase()
    .trim()
    .replace(/°/g, "")
    .replace(/\s+/g, "_");

  // "N° 8" normalizza in "n_8": è un alias di "numero_8".
  if (normalizzato === "n_8" || normalizzato === "no_8") {
    return "numero_8";
  }

  return normalizzato;
}


  function rimuoviDallaPanchina(
    giocatoreId: string
  ) {
    aggiornaConvocazione(
      giocatoreId,
      {
        convocato: false,
        titolare: false,
        capitano: false,
        vicecapitano: false,
        posizione: "panchina",
        // Liberare il numero insieme al posto: altrimenti resta occupato
        // da un giocatore che non e' piu' della partita e il numero non
        // e' piu' riassegnabile a nessun altro.
        numero_maglia: null,
        ordine: null,
      }
    );
  }

  /**
   * Svuota la formazione: titolari e panchina tornano tutti "non
   * convocato", senza numero, senza capitano/vicecapitano e senza ruolo
   * panchina. Agisce solo sullo stato locale: per renderlo definitivo
   * serve "Salva convocazioni", che lato server cancella le righe dei non
   * convocati.
   */
  function pulisciFormazione() {
    const convocati = convocazioniState.filter(
      (item) => item.convocato
    ).length;

    if (convocati === 0) return;

    const conferma = window.confirm(
      `Vuoi togliere tutti i ${convocati} giocatori dalla formazione, panchina compresa? Dovrai poi salvare per rendere la modifica definitiva.`
    );

    if (!conferma) return;

    setConvocazioniState((prev) =>
      prev.map((item) => ({
        ...item,
        convocato: false,
        titolare: false,
        capitano: false,
        vicecapitano: false,
        posizione: "panchina",
        // Il numero va liberato insieme al posto, altrimenti resta
        // occupato da un giocatore che non e' piu' della partita:
        // stessa regola di rimuoviDallaPanchina.
        numero_maglia: null,
        ordine: null,
        ruolo_panchina: null,
        note: null,
      }))
    );

    setMessage(
      "Formazione svuotata. Premi \u201cSalva convocazioni\u201d per confermare."
    );
  }

  function salvaStats() {
    setMessage(null);

    startTransition(async () => {
      try {
        const risultato = await salvaStatistichePartita({
          partita_id: partita.id,
          ...stats,
          note: stats.note,
        });

        if (!risultato.ok) {
          setMessage(risultato.error);
          return;
        }

        setMessage(
          "Statistiche salvate correttamente."
        );
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Errore durante il salvataggio."
        );
      }
    });
  }

  function salvaConvocazioni() {
    setMessage(null);

    startTransition(async () => {
      try {
        /*
         * Si inviano TUTTE le righe, non solo i convocati. Mandando solo
         * i convocati, togliere un giocatore da una convocazione gia'
         * salvata non aveva alcun effetto: la sua riga non arrivava al
         * server, l'upsert non la toccava e restava convocato = true.
         * E' il motivo per cui una convocazione salvata sembrava non piu'
         * modificabile. Il server ora rimuove le righe non convocate.
         */
        await salvaConvocazioniPartita(partita.id, convocazioniState);

        setMessage(
          "Convocazioni salvate correttamente."
        );
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Errore durante il salvataggio."
        );
      }
    });
  }

  /**
   * Pubblica: salva le convocazioni e apre l'anteprima da cui inviare la
   * comunicazione alla squadra. Se i controlli segnalano problemi chiede
   * conferma prima di procedere.
   */
  function pubblicaConvocazione() {
    const titolariVuoti = titolari.filter((slot) => !slot.giocatore).length;
    const avvisi: string[] = [];
    if (titolariVuoti > 0) avvisi.push(`${titolariVuoti} titolari mancanti`);
    if (troppiAnnoSoglia) avvisi.push(messaggioAnnoSoglia);
    if (
      avvisi.length > 0 &&
      !window.confirm(`Attenzione: ${avvisi.join(", ")}. Pubblicare comunque?`)
    ) {
      return;
    }

    setMessage(null);
    startTransition(async () => {
      try {
        await salvaConvocazioniPartita(partita.id, convocazioniState);
        setMessage("Convocazioni salvate. Controlla l'anteprima e invia la comunicazione.");
        setShowAnteprima(true);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Errore durante il salvataggio.");
      }
    });
  }

  const squadraCasa =
    normalizeRel(partita.squadra_casa);

  const squadraFuori =
    normalizeRel(partita.squadra_fuori);

  const nomeSquadraCasa =
    squadraCasa?.nome ??
    "Squadra casa";

  const nomeSquadraFuori =
    squadraFuori?.nome ??
    "Squadra fuori";

  const puntiSquadraCasa =
    partita.casa_fuori === "fuori"
      ? stats.punti_subiti
      : stats.punti_fatti;
  const puntiSquadraFuori =
    partita.casa_fuori === "fuori"
      ? stats.punti_fatti
      : stats.punti_subiti;

  const titolari = formazione.map((slot) => {
  const convocazione = convocazioniState.find(
    (item) => item.posizione === slot.posizione
  );

  return {
    ...slot,
    convocazione,
    giocatore: convocazione
      ? giocatoriMap.get(convocazione.giocatore_id)
      : null,
  };
});

  const numeroConvocati = convocazioniState.filter(
    (item) => item.convocato
  ).length;

  /*
   * CONTROLLO GIOCATORI 2008
   * =========================
   * Conta i convocati (titolari + panchina) nati nell'anno soglia.
   * Il conteggio parte da `convocazioniState`, non dalla lista dei
   * titolari: un giocatore in panchina pesa sul limite esattamente
   * come uno schierato in campo.
   */
  const convocatiAnnoSoglia = convocazioniState.filter(
    (item) =>
      item.convocato &&
      annoNascita(giocatoriMap.get(item.giocatore_id)) === ANNO_SOGLIA
  ).length;

  const troppiAnnoSoglia = convocatiAnnoSoglia > MAX_ANNO_SOGLIA;

  const messaggioAnnoSoglia = `Presenti ${convocatiAnnoSoglia} ${ANNO_SOGLIA} nella formazione`;

  const giocatoriPanchina = giocatori.filter(
    (giocatore) => {
      const convocazione =
        convocazioniState.find(
          (item) =>
            item.giocatore_id === giocatore.id
        );

      return (
        convocazione?.convocato &&
        convocazione.posizione === "panchina"
      );
    }
  );

  const giocatoriDisponibiliPanchina = giocatori.filter((giocatore) => {
  const convocazione = convocazioniState.find(
    (item) => item.giocatore_id === giocatore.id
  );

  return !convocazione?.convocato;
});

  /*
   * ANTEPRIMA CONVOCAZIONI + COMUNICAZIONE FORMAZIONE
   * ==================================================
   * Panchina ordinata per numero di maglia (i giocatori senza
   * numero finiscono in coda), usata sia nell'anteprima sia nel
   * testo generato per la comunicazione.
   */
  const panchinaOrdinata = [...giocatoriPanchina].sort((a, b) => {
    const convA = convocazioniState.find(
      (item) => item.giocatore_id === a.id
    );
    const convB = convocazioniState.find(
      (item) => item.giocatore_id === b.id
    );

    const numA = convA?.numero_maglia ?? 999;
    const numB = convB?.numero_maglia ?? 999;

    return numA - numB;
  });

  const titoloComunicazioneFormazione = `Formazione per partita ${nomeSquadraCasa} vs ${nomeSquadraFuori}`;

  /*
   * PDF DELLA FORMAZIONE
   * =====================
   * Stesse righe che si vedono a schermo, nello stesso ordine: i
   * titolari seguono la numerazione 1-15 delle posizioni, la panchina
   * l'ordine per numero di maglia già calcolato sopra.
   */
  const dataPartitaEstesa = partita.data_partita
    ? new Date(partita.data_partita).toLocaleDateString("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

  function gradoConvocazione(convocazione?: ConvocazioneState | null) {
    if (convocazione?.capitano) return "C";

    if (convocazione?.vicecapitano) return "V";

    return "";
  }

  function annoPerPdf(giocatore?: Giocatore | null) {
    const anno = annoNascita(giocatore);

    return anno ? String(anno) : "";
  }

  async function apriAnteprimaPdfFormazione() {
    // jsPDF caricato solo al momento della generazione.
    const { generaPdfConvocazioni } = await import("@/lib/pdf-convocazioni");

    const righeTitolari: RigaFormazionePdf[] = titolari.map((slot) => ({
      numero: slot.numero,
      nominativo: slot.giocatore
        ? cognomeNome(slot.giocatore)
        : "Non assegnato",
      grado: gradoConvocazione(slot.convocazione),
      anno: annoPerPdf(slot.giocatore),
    }));

    const righePanchina: RigaFormazionePdf[] = panchinaOrdinata.map(
      (giocatore) => {
        const convocazione = convocazioniState.find(
          (item) => item.giocatore_id === giocatore.id
        );

        return {
          numero: convocazione?.numero_maglia ?? null,
          nominativo: cognomeNome(giocatore),
          grado: gradoConvocazione(convocazione),
          anno: annoPerPdf(giocatore),
        };
      }
    );

    const generato = generaPdfConvocazioni({
      titolo: `${nomeSquadraCasa} vs ${nomeSquadraFuori}`,
      dettagli: [
        { label: "Data", value: dataPartitaEstesa },
        { label: "Ora", value: partita.ora_partita ?? "" },
        { label: "Luogo", value: partita.luogo ?? "" },
        {
          label: "Casa / Fuori",
          value:
            partita.casa_fuori === "casa"
              ? "In casa"
              : partita.casa_fuori === "fuori"
              ? "In trasferta"
              : "",
        },
        { label: "Tipo partita", value: partita.tipo_partita ?? "" },
        { label: "Convocati", value: String(numeroConvocati) },
      ],
      titolari: righeTitolari,
      panchina: righePanchina,
      coloreClub,
      nomeFile: `formazione-${nomeSquadraCasa}-${nomeSquadraFuori}-${
        partita.data_partita ?? ""
      }`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .concat(".pdf"),
    });

    const blobUrl = URL.createObjectURL(generato.doc.output("blob"));

    setPdfInAnteprima({ ...generato, blobUrl });
  }

  function chiudiAnteprimaPdfFormazione() {
    if (pdfInAnteprima) {
      URL.revokeObjectURL(pdfInAnteprima.blobUrl);
    }

    setPdfInAnteprima(null);
  }

  function testoFormazione() {
    const righeTitolari = titolari
      .map((slot) => {
        const nome = slot.giocatore
          ? nomeGiocatore(slot.giocatore)
          : "Non assegnato";

        const badge = slot.convocazione?.capitano
          ? " (C)"
          : slot.convocazione?.vicecapitano
          ? " (VC)"
          : "";

        return `${slot.numero}. ${slot.label} - ${nome}${badge}`;
      })
      .join("\n");

    const righePanchina = panchinaOrdinata
      .map((giocatore) => {
        const convocazione = convocazioniState.find(
          (item) => item.giocatore_id === giocatore.id
        );

        const numero = convocazione?.numero_maglia
          ? `${convocazione.numero_maglia}. `
          : "";

        return `${numero}${nomeGiocatore(giocatore)}`;
      })
      .join(", ");

    const dataFormattata = partita.data_partita
      ? new Date(partita.data_partita).toLocaleDateString("it-IT", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })
      : "";

    const rigaData = [dataFormattata, partita.ora_partita, partita.luogo]
      .filter(Boolean)
      .join(" - ");

    return [
      `${nomeSquadraCasa} vs ${nomeSquadraFuori}`,
      rigaData,
      "",
      "Formazione titolare:",
      righeTitolari,
      righePanchina ? `\nPanchina: ${righePanchina}` : "",
    ]
      .filter((riga) => riga !== "")
      .join("\n");
  }

  async function inviaComunicazioneFormazione() {
    if (inviandoComunicazione) return;

    setInviandoComunicazione(true);

    try {
      const {
        data: { user },
      } = await getClientUser();

      if (!user) {
        showToast({
          type: "error",
          title: "Non autenticato",
          message: "Effettua di nuovo l'accesso e riprova.",
        });

        return;
      }

      const { data: profilo, error: profiloError } = await supabase
        .from("profili")
        .select("id")
        .eq("auth_user_id", user.id)
        .single();

      if (profiloError || !profilo) {
        showToast({
          type: "error",
          title: "Profilo non trovato",
          message: "Impossibile creare la comunicazione.",
        });

        return;
      }

      const { data: creata, error } = await supabase
        .from("comunicazioni")
        .insert({
          club_id: partita.club_id,
          titolo: titoloComunicazioneFormazione,
          descrizione: testoFormazione(),
          destinatari_tipo: ["tutti"],
          destinatari_profili: [],
          destinatari_giocatori: [],
          created_by: profilo.id,
          updated_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (error || !creata?.id) {
        showToast({
          type: "error",
          title: "Comunicazione non creata",
          message:
            error?.message ||
            "Errore durante la creazione della comunicazione.",
        });

        return;
      }

      setShowAnteprima(false);

      const response = await fetch("/api/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comunicazione_id: creata.id }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.success) {
        showToast({
          type: "error",
          title: "Comunicazione creata, notifiche push non inviate",
          message:
            result?.message ||
            "Errore durante l'invio delle notifiche push.",
        });

        return;
      }

      const {
        destinatari = 0,
        dispositivi = 0,
        sent = 0,
        failed = 0,
      } = result;

      if (dispositivi === 0) {
        showToast({
          type: "info",
          title: "Formazione pubblicata",
          message: `Notifica in-app creata per ${destinatari} destinatari. Nessun dispositivo con notifiche push attive.`,
        });

        return;
      }

      showToast({
        type: failed > 0 ? "error" : "success",
        title: "Formazione pubblicata",
        message: `Push inviata a ${sent} dispositivi su ${dispositivi}${
          failed > 0 ? ` (${failed} falliti)` : ""
        }.`,
      });
    } catch (err) {
      console.error("Errore invio comunicazione formazione:", err);

      showToast({
        type: "error",
        title: "Errore",
        message:
          err instanceof Error
            ? err.message
            : "Errore imprevisto durante l'invio della comunicazione.",
      });
    } finally {
      setInviandoComunicazione(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* =====================================================
          HEADER
      ====================================================== */}
      <div
        className="
          overflow-hidden
          rounded-2xl
          border border-zinc-800
          bg-zinc-950
          p-4
          sm:rounded-3xl
          sm:p-6
        "
        style={{
          boxShadow: `0 0 40px color-mix(in srgb, var(--club) 9%, transparent)`,
        }}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div
              className="
                mb-3
                inline-flex
                items-center
                gap-2
                rounded-full
                border
                px-3
                py-1
                text-xs
                font-bold
                uppercase
                tracking-[0.18em]
                sm:text-xs
                sm:tracking-[0.25em]
              "
              style={{
                borderColor: "color-mix(in srgb, var(--club) 33%, transparent)",
                backgroundColor: "color-mix(in srgb, var(--club) 9%, transparent)",
                color: "var(--club-ink)",
              }}
            >
              <Trophy className="h-3.5 w-3.5 shrink-0" />

              Gestione Partita
            </div>

            <h2 className="break-words text-2xl font-black leading-tight text-white sm:text-3xl">
              {nomeSquadraCasa}

              <span className="mx-2 text-zinc-600">
                vs
              </span>

              {nomeSquadraFuori}
            </h2>

            <p className="mt-2 text-sm leading-6 text-zinc-400">
              Modifica punteggio, statistiche e
              convocazioni della partita.
            </p>

            {isAdmin && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOpenModificaDettagli(true)}
                  className="
                    inline-flex
                    items-center
                    gap-2
                    rounded-xl
                    border
                    px-3
                    py-2
                    text-xs
                    font-bold
                    uppercase
                    tracking-wider
                    transition
                  "
                  style={{
                    borderColor: "color-mix(in srgb, var(--club) 27%, transparent)",
                    backgroundColor: "color-mix(in srgb, var(--club) 7%, transparent)",
                    color: "var(--club-ink)",
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Modifica dettagli
                </button>

                <button
                  type="button"
                  onClick={handleEliminaPartita}
                  disabled={isDeleting}
                  className="
                    inline-flex
                    items-center
                    gap-2
                    rounded-xl
                    border
                    border-red-500/30
                    bg-red-500/10
                    px-3
                    py-2
                    text-xs
                    font-bold
                    uppercase
                    tracking-wider
                    text-red-300
                    transition
                    hover:bg-red-500/20
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                  "
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isDeleting ? "Eliminazione..." : "Elimina partita"}
                </button>
              </div>
            )}
          </div>

          <div
            className="
              flex
              shrink-0
              items-center
              justify-between
              gap-5
              rounded-2xl
              border
              px-4
              py-3
              md:block
              md:px-5
              md:text-center
            "
            style={{
              borderColor: "color-mix(in srgb, var(--club) 27%, transparent)",
              backgroundColor: "color-mix(in srgb, var(--club) 7%, transparent)",
            }}
          >
            <p className="text-xs uppercase tracking-widest text-zinc-400 sm:text-xs">
              Risultato
            </p>

            <p className="text-2xl font-black text-white sm:text-3xl">
              {puntiSquadraCasa}

              <span className="mx-2 text-zinc-600">
                -
              </span>

              {puntiSquadraFuori}
            </p>
          </div>
        </div>
      </div>

      {/* =====================================================
          TAB
      ====================================================== */}
      <div className="min-w-0 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 p-2">
        <div
          className="
            flex
            w-full
            gap-2
            overflow-x-auto
            overscroll-x-contain
            pb-1
            [-ms-overflow-style:none]
            [scrollbar-width:none]
            [&::-webkit-scrollbar]:hidden
          "
        >
          <button
            type="button"
            onClick={() => setTab("risultato")}
            className="
              inline-flex
              shrink-0
              items-center
              gap-2
              whitespace-nowrap
              rounded-xl
              px-4
              py-3
              text-sm
              font-bold
              transition
            "
            style={
              tab === "risultato"
                ? {
                    color: coloreClub,
                    backgroundColor: `${coloreClub}20`,
                    border: `1px solid ${coloreClub}55`,
                  }
                : {
                    color: "var(--muted)",
                    border:
                      "1px solid transparent",
                  }
            }
          >
            <CircleDot className="h-4 w-4 shrink-0" />

            <span className="sm:hidden">
              Statistiche
            </span>

            <span className="hidden sm:inline">
              Punteggio e statistiche
            </span>
          </button>

          {canViewConvocazioni && (
          <button
            type="button"
            onClick={() => setTab("convocazioni")}
            className="
              inline-flex
              shrink-0
              items-center
              gap-2
              whitespace-nowrap
              rounded-xl
              px-4
              py-3
              text-sm
              font-bold
              transition
            "
            style={
              tab === "convocazioni"
                ? {
                    color: coloreClub,
                    backgroundColor: `${coloreClub}20`,
                    border: `1px solid ${coloreClub}55`,
                  }
                : {
                    color: "var(--muted)",
                    border:
                      "1px solid transparent",
                  }
            }
          >
            <Users className="h-4 w-4 shrink-0" />

            Convocazioni
          </button>
          )}
        </div>
      </div>

      {/* =====================================================
          MESSAGGIO
      ====================================================== */}
      {message && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-zinc-300">
          {message}
        </div>
      )}

      {/* =====================================================
          TAB RISULTATO
      ====================================================== */}
      {tab === "risultato" && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:rounded-3xl sm:p-5">
          <div className="mb-5 flex items-center gap-3">
            <Shield
              className="h-5 w-5 shrink-0"
              style={{
                color: "var(--club-ink)",
              }}
            />

            <h2 className="text-lg font-black text-white sm:text-xl">
              Punteggio e statistiche
            </h2>
          </div>

          {/* Solo l'admin può modificare punteggio/statistiche: il
              fieldset disabilita nativamente tutti gli input/select/
              textarea al suo interno (anche quelli dentro i componenti
              GruppoStatistiche/StatInput), senza dover passare un prop
              disabled a ciascuno singolarmente. */}
          <fieldset
            disabled={!isAdmin}
            className={!isAdmin ? "opacity-60" : undefined}
          >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <GruppoStatistiche icon={Trophy} titolo="Punteggio" coloreClub={coloreClub}>
              <StatInput
                label="Fatti"
                tone="positivo"
                value={stats.punti_fatti}
                onChange={(v) => setStats((prev) => ({ ...prev, punti_fatti: v }))}
              />
              <StatInput
                label="Subiti"
                tone="negativo"
                value={stats.punti_subiti}
                onChange={(v) => setStats((prev) => ({ ...prev, punti_subiti: v }))}
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={CircleDot} titolo="Mete" coloreClub={coloreClub}>
              <StatInput
                label="Fatte"
                tone="positivo"
                value={stats.mete_fatte}
                onChange={(v) => setStats((prev) => ({ ...prev, mete_fatte: v }))}
              />
              <StatInput
                label="Subite"
                tone="negativo"
                value={stats.mete_subite}
                onChange={(v) => setStats((prev) => ({ ...prev, mete_subite: v }))}
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={Target} titolo="Trasformazioni" coloreClub={coloreClub}>
              <StatInput
                label="Fatte"
                tone="positivo"
                value={stats.trasformazioni_fatte}
                onChange={(v) =>
                  setStats((prev) => ({ ...prev, trasformazioni_fatte: v }))
                }
              />
              <StatInput
                label="Subite"
                tone="negativo"
                value={stats.trasformazioni_subite}
                onChange={(v) =>
                  setStats((prev) => ({ ...prev, trasformazioni_subite: v }))
                }
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={Goal} titolo="Calci piazzati" coloreClub={coloreClub}>
              <StatInput
                label="Totali"
                tone="neutro"
                value={stats.calci_piazzati_totali}
                onChange={(v) =>
                  setStats((prev) => ({ ...prev, calci_piazzati_totali: v }))
                }
              />
              <StatInput
                label="Fatti"
                tone="positivo"
                value={stats.calci_piazzati_fatti}
                onChange={(v) =>
                  setStats((prev) => ({ ...prev, calci_piazzati_fatti: v }))
                }
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={AlertTriangle} titolo="Disciplina" coloreClub={coloreClub}>
              <StatInput
                label="Ammonizioni"
                tone="neutro"
                value={stats.ammonizioni}
                onChange={(v) => setStats((prev) => ({ ...prev, ammonizioni: v }))}
              />
              <StatInput
                label="Espulsioni"
                tone="negativo"
                value={stats.espulsioni}
                onChange={(v) => setStats((prev) => ({ ...prev, espulsioni: v }))}
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={Layers} titolo="Punti di incontro" coloreClub={coloreClub}>
              <StatInput
                label="Vinti"
                tone="positivo"
                value={stats.punti_incontro_vinti}
                onChange={(v) => setStats((prev) => ({ ...prev, punti_incontro_vinti: v }))}
              />
              <StatInput
                label="Persi"
                tone="negativo"
                value={stats.punti_incontro_persi}
                onChange={(v) => setStats((prev) => ({ ...prev, punti_incontro_persi: v }))}
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={RefreshCw} titolo="Touche" coloreClub={coloreClub}>
              <StatInput
                label="Vinte"
                tone="positivo"
                value={stats.touche_vinte}
                onChange={(v) => setStats((prev) => ({ ...prev, touche_vinte: v }))}
              />
              <StatInput
                label="Perse"
                tone="negativo"
                value={stats.touche_perse}
                onChange={(v) => setStats((prev) => ({ ...prev, touche_perse: v }))}
              />
              <StatInput
                label="Touche Totali"
                tone="neutro"
                fullWidth
                value={stats.touche_totali}
                onChange={(v) => setStats((prev) => ({ ...prev, touche_totali: v }))}
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={Repeat} titolo="Mischie" coloreClub={coloreClub}>
              <StatInput
                label="Vinte"
                tone="positivo"
                value={stats.mischie_vinte}
                onChange={(v) => setStats((prev) => ({ ...prev, mischie_vinte: v }))}
              />
              <StatInput
                label="Perse"
                tone="negativo"
                value={stats.mischie_perse}
                onChange={(v) => setStats((prev) => ({ ...prev, mischie_perse: v }))}
              />
              <StatInput
                label="Mischie Totali"
                tone="neutro"
                fullWidth
                value={stats.mischie_totali}
                onChange={(v) => setStats((prev) => ({ ...prev, mischie_totali: v }))}
              />
            </GruppoStatistiche>

            <GruppoStatistiche icon={ShieldCheck} titolo="Placcaggi" coloreClub={coloreClub}>
              <StatInput
                label="Efficaci"
                tone="positivo"
                value={stats.placcaggi_efficaci}
                onChange={(v) => setStats((prev) => ({ ...prev, placcaggi_efficaci: v }))}
              />
              <StatInput
                label="Non efficaci"
                tone="negativo"
                value={stats.placcaggi_non_efficaci}
                onChange={(v) => setStats((prev) => ({ ...prev, placcaggi_non_efficaci: v }))}
              />
            </GruppoStatistiche>
          </div>

          <label className="mt-4 block space-y-2">
            <span className="text-sm font-semibold text-zinc-300">
              Note
            </span>

            <textarea
              value={stats.note}
              onChange={(event) =>
                setStats((prev) => ({
                  ...prev,
                  note: event.target.value,
                }))
              }
              rows={4}
              className="
                w-full
                resize-none
                rounded-xl
                border border-zinc-800
                bg-zinc-900
                px-4
                py-3
                text-base
                text-white
                outline-none
                transition
              "
            />
          </label>
          </fieldset>

          {isAdmin && (
          <button
            type="button"
            onClick={salvaStats}
            disabled={isPending}
            className="
              mt-5
              inline-flex
              w-full
              items-center
              justify-center
              gap-2
              rounded-xl
              px-5
              py-3
              text-sm
              font-bold
              text-zinc-950
              disabled:opacity-60
              sm:w-auto
            "
            style={{
              backgroundColor: "var(--club)",
            }}
          >
            <Save className="h-4 w-4" />

            {isPending
              ? "Salvataggio..."
              : "Salva statistiche"}
          </button>
          )}
        </div>
      )}

      {/* =====================================================
          TAB CONVOCAZIONI
      ====================================================== */}
      {canViewConvocazioni && tab === "convocazioni" && (
        <div id="convocazioni" className="scroll-mt-6">
          <FormazioneRugby
            titolari={titolari.map((slot) => ({
              posizione: slot.posizione,
              label: slot.label,
              numero: slot.numero,
              giocatore: slot.giocatore ?? null,
              capitano: slot.convocazione?.capitano,
              vicecapitano: slot.convocazione?.vicecapitano,
            }))}
            panchina={panchinaOrdinata.map((giocatore) => ({
              giocatore,
              numero:
                convocazioniState.find((item) => item.giocatore_id === giocatore.id)
                  ?.numero_maglia ?? null,
            }))}
            disponibili={giocatoriDisponibiliPanchina}
            statoGiocatori={statoGiocatori}
            ruoliDi={(id) => {
              const g = giocatoriMap.get(id);
              return [normalizzaRuolo(g?.ruolo_1), normalizzaRuolo(g?.ruolo_2)].filter(
                (r): r is string => !!r
              );
            }}
            modificabile={isAdmin}
            inCorso={isPending}
            avvisoExtra={troppiAnnoSoglia ? messaggioAnnoSoglia : null}
            onTitolare={(posizione, giocatoreId, numero) =>
              assegnaGiocatore(posizione as PosizioneRugby, giocatoreId, numero)
            }
            onScambia={(a, b) => {
              const idA = convocazioniState.find((c) => c.posizione === a.posizione)?.giocatore_id;
              const idB = convocazioniState.find((c) => c.posizione === b.posizione)?.giocatore_id;
              if (!idA || !idB) return;
              setConvocazioniState((prev) =>
                prev.map((item) => {
                  if (item.giocatore_id === idA) {
                    return { ...item, posizione: b.posizione as PosizioneRugby, numero_maglia: b.numero, ordine: b.numero };
                  }
                  if (item.giocatore_id === idB) {
                    return { ...item, posizione: a.posizione as PosizioneRugby, numero_maglia: a.numero, ordine: a.numero };
                  }
                  return item;
                })
              );
            }}
            onPanchina={(giocatoreId, numero) =>
              aggiornaConvocazione(giocatoreId, {
                convocato: true,
                titolare: false,
                posizione: "panchina",
                numero_maglia: numero,
                ordine: numero,
              })
            }
            onFuori={rimuoviDallaPanchina}
            onCapitano={ciclaCapitano}
            onSalvaBozza={salvaConvocazioni}
            onPubblica={pubblicaConvocazione}
            onPulisci={pulisciFormazione}
            onAnteprima={() => setShowAnteprima(true)}
            onPdf={() => void apriAnteprimaPdfFormazione()}
          />
        </div>
      )}

      {isAdmin && (
        <ModificaDettagliPartitaModal
          open={openModificaDettagli}
          onClose={() => setOpenModificaDettagli(false)}
          onSaved={() => router.refresh()}
          brand={coloreClub}
          partitaId={partita.id}
          squadre={squadreDisponibili}
          valoriIniziali={{
            squadra_casa_id: partita.squadra_casa_id ?? "",
            squadra_fuori_id: partita.squadra_fuori_id ?? "",
            casa_fuori: partita.casa_fuori,
            data_partita: partita.data_partita ?? "",
            ora_partita: partita.ora_partita ?? "",
            luogo: partita.luogo ?? "",
            tipo_partita: partita.tipo_partita ?? "campionato",
            note: partita.note ?? "",
          }}
        />
      )}

      {/* =====================================================
          ANTEPRIMA PDF FORMAZIONE
      ====================================================== */}
      {canViewConvocazioni && pdfInAnteprima && (
        <div className="fixed inset-0 z-[110] overflow-y-auto bg-scrim px-3 py-4 backdrop-blur-sm sm:px-6 sm:py-8">
          <div
            className="mx-auto min-w-0 max-w-4xl overflow-x-hidden rounded-3xl border bg-app p-4 shadow-2xl sm:p-6"
            style={{
              borderColor: "color-mix(in srgb, var(--club) 33%, transparent)",
              boxShadow: `0 30px 80px color-mix(in srgb, var(--club) 13%, transparent)`,
            }}
          >
            <PdfPreviewModal
              blobUrl={pdfInAnteprima.blobUrl}
              nomeFile={pdfInAnteprima.nomeFile}
              themeColor={coloreClub}
              onDownload={() =>
                void import("@/lib/pdf-convocazioni").then((m) =>
                  m.scaricaPdfConvocazioni(pdfInAnteprima)
                )
              }
              onClose={chiudiAnteprimaPdfFormazione}
            />
          </div>
        </div>
      )}

      {/* =====================================================
          ANTEPRIMA CONVOCAZIONI
      ====================================================== */}
      {canViewConvocazioni && showAnteprima && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-scrim p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:rounded-3xl">
            {/* HEADER */}
            <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-black text-white">
                  Anteprima convocazioni
                </h3>

                <p className="truncate text-sm text-zinc-400">
                  {nomeSquadraCasa} vs {nomeSquadraFuori}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAnteprima(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-800 text-zinc-400 transition hover:bg-white/5 hover:text-white"
                aria-label="Chiudi anteprima"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* CONTENUTO */}
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
              {/* AVVISO LIMITE GIOCATORI 2008 */}
              {troppiAnnoSoglia && (
                <p
                  role="alert"
                  className="mb-4 flex items-center gap-2 rounded-xl border border-red-900/70 bg-red-950/40 px-3 py-2 text-sm font-bold text-red-300"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
                  {messaggioAnnoSoglia}
                </p>
              )}

              <h4 className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-zinc-500">
                <Shirt className="h-3.5 w-3.5" style={{ color: "var(--club-ink)" }} />
                Formazione titolare
              </h4>

              <div className="space-y-2">
                {titolari.map((slot) => (
                  <div
                    key={slot.posizione}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="w-6 shrink-0 text-right text-base font-black"
                        style={{ color: "var(--club-ink)" }}
                      >
                        {slot.numero}
                      </span>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">
                          {slot.giocatore
                            ? nomeGiocatoreConAnno(slot.giocatore)
                            : "Non assegnato"}
                        </p>

                        <p className="truncate text-xs uppercase tracking-wide text-zinc-500">
                          {slot.label}
                        </p>
                      </div>
                    </div>

                    {(slot.convocazione?.capitano ||
                      slot.convocazione?.vicecapitano) && (
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-xs font-black"
                        style={{
                          backgroundColor: "color-mix(in srgb, var(--club) 13%, transparent)",
                          color: "var(--club-ink)",
                        }}
                      >
                        {slot.convocazione?.capitano ? "C" : "VC"}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <h4 className="mb-3 mt-6 flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-zinc-500">
                <Users className="h-3.5 w-3.5" style={{ color: "var(--club-ink)" }} />
                Panchina
              </h4>

              {panchinaOrdinata.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  Nessun giocatore in panchina.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {panchinaOrdinata.map((giocatore) => {
                    const convocazione = convocazioniState.find(
                      (item) => item.giocatore_id === giocatore.id
                    );

                    return (
                      <span
                        key={giocatore.id}
                        className="rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300"
                      >
                        {convocazione?.numero_maglia
                          ? `${convocazione.numero_maglia}. `
                          : ""}
                        {nomeGiocatoreConAnno(giocatore)}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* FOOTER */}
            <div className="flex flex-col gap-2 border-t border-zinc-800 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                onClick={() => setShowAnteprima(false)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-800 px-5 py-3 text-sm font-bold text-zinc-300 transition hover:bg-white/5 sm:order-1"
              >
                Chiudi
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={inviaComunicazioneFormazione}
                  disabled={inviandoComunicazione}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-zinc-950 disabled:opacity-60 sm:order-2"
                  style={{ backgroundColor: "var(--club)" }}
                  title={titoloComunicazioneFormazione}
                >
                  {inviandoComunicazione ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Invio in corso...
                    </>
                  ) : (
                    <>
                      <Megaphone className="h-4 w-4" />
                      Invia comunicazione a tutti
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
