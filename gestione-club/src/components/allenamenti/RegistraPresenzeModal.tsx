"use client";

import { urlImmagine } from "@/lib/immagini";
import { useMemo, useState } from "react";
import Image from "next/image";
import { Clock, Dumbbell, Pencil, Trash2, X } from "lucide-react";

import { DateInput } from "@/components/ui/DateInput";
import { AppelloMobile } from "@/components/allenamenti/AppelloMobile";

export type StatoPresenza = "PM" | "PP" | "P" | "I" | "AG" | "AI";

type StatoPresenzaDef = {
  sigla: StatoPresenza;
  label: string;
};

// Stessa forma del tipo Allenamento definito in allenamenti/page.tsx: deve
// combaciare esattamente, perché salvaPresenza/eliminaPresenza (passate come
// prop da quella pagina) sono tipizzate su quell'oggetto completo, non solo
// sui campi usati per il menu a tendina.
type AllenamentoOpzione = {
  id: string;
  club_id: string;
  squadra_id: string | null;
  titolo: string | null;
  tipo_allenamento: string | null;
  data_allenamento: string;
  ora_inizio: string | null;
  ora_fine: string | null;
  luogo: string | null;
  obiettivo: string | null;
  note: string | null;
  durata_minuti: number | null;
  stato: string;
  created_at: string;
};

type Giocatore = {
  id: string;
  nome: string;
  cognome: string;
  foto_url: string | null;
};

type Props = {
  allenamenti: AllenamentoOpzione[];
  giocatori: Giocatore[];
  isAdmin: boolean;
  themeColor: string;
  formattaData: (data: string) => string;
  statiPresenza: StatoPresenzaDef[];
  coloreStato: Record<StatoPresenza, string>;
  statoGiocatore: (
    allenamentoId: string,
    giocatoreId: string,
  ) => StatoPresenza | undefined;
  salvaPresenza: (
    allenamento: AllenamentoOpzione,
    giocatoreId: string,
    stato: StatoPresenza,
    giustificazione?: string | null,
  ) => void | Promise<void>;
  /**
   * Motivo gia' salvato per l'assenza giustificata di quel giocatore in
   * quella giornata, per riaprire il popup in modifica invece che vuoto.
   */
  giustificazioneGiocatore: (
    allenamentoId: string,
    giocatoreId: string,
  ) => string | null;
  eliminaPresenza: (
    allenamentoId: string,
    giocatoreId: string,
  ) => void | Promise<void>;
  /** Quante presenze risultano salvate in quella giornata. */
  presenzeRegistrateInData: (data: string) => number;
  /** Cancella in un colpo solo tutta la registrazione della giornata. */
  eliminaRegistrazioneGiornata: (data: string) => void | Promise<void>;
  onClose: () => void;
};

export default function RegistraPresenzeModal({
  allenamenti,
  giocatori,
  isAdmin,
  themeColor,
  formattaData,
  statiPresenza,
  coloreStato,
  statoGiocatore,
  salvaPresenza,
  giustificazioneGiocatore,
  eliminaPresenza,
  presenzeRegistrateInData,
  eliminaRegistrazioneGiornata,
  onClose,
}: Props) {
  /*
   * Le presenze sono per GIORNATA: si sceglie una data e a fianco si
   * vedono gli allenamenti individuati in quel giorno. Gli stati
   * PM/PP/P dicono poi a quali sedute il giocatore ha partecipato.
   */
  const dateConSeduta = useMemo(
    () =>
      Array.from(
        new Set(allenamenti.map((item) => item.data_allenamento)),
      ).sort((a, b) => b.localeCompare(a)),
    [allenamenti],
  );

  const [data, setData] = useState<string>(dateConSeduta[0] ?? "");

  const allenamentiDelGiorno = useMemo(
    () =>
      allenamenti
        .filter((item) => item.data_allenamento === data)
        .sort((a, b) =>
          (a.ora_inizio ?? "").localeCompare(b.ora_inizio ?? ""),
        ),
    [allenamenti, data],
  );

  /*
   * salvaPresenza ha bisogno di un allenamento per ricavare club, squadra
   * e data: essendo la presenza giornaliera ne basta uno qualsiasi del
   * giorno, il primo in ordine di orario.
   */
  const allenamentoRiferimento = allenamentiDelGiorno[0] ?? null;

  /*
   * Assenza giustificata: prima di salvare si chiede il motivo. Il popup
   * si apre sia segnando "AG" sia cliccando la matita accanto a
   * un'assenza gia' registrata, per correggere il testo senza dover
   * togliere e rimettere lo stato.
   */
  const [giustificazioneAperta, setGiustificazioneAperta] = useState<{
    giocatore: Giocatore;
    testo: string;
  } | null>(null);

  const [salvandoGiustificazione, setSalvandoGiustificazione] =
    useState(false);

  const [eliminandoGiornata, setEliminandoGiornata] = useState(false);

  const registrateNelGiorno = data ? presenzeRegistrateInData(data) : 0;

  /*
   * Elimina la registrazione dell'intera giornata. La conferma dice
   * quante righe spariscono e cosa comporta: senza righe la data esce
   * anche dai report presenze, non resta a zero per cento.
   */
  async function confermaEliminaGiornata() {
    if (!data || registrateNelGiorno === 0) return;

    const conferma = window.confirm(
      `Eliminare la registrazione delle presenze del ${formattaData(
        data,
      )}? Verranno cancellate ${registrateNelGiorno} presenze e la giornata tornera' "non registrata", quindi non comparira' piu' nei report. L'operazione non e' reversibile.`,
    );

    if (!conferma) return;

    setEliminandoGiornata(true);

    try {
      await eliminaRegistrazioneGiornata(data);
    } finally {
      setEliminandoGiornata(false);
    }
  }

  function apriGiustificazione(giocatore: Giocatore) {
    if (!allenamentoRiferimento) return;

    setGiustificazioneAperta({
      giocatore,
      testo:
        giustificazioneGiocatore(allenamentoRiferimento.id, giocatore.id) ??
        "",
    });
  }

  async function confermaGiustificazione() {
    if (!giustificazioneAperta || !allenamentoRiferimento) return;

    setSalvandoGiustificazione(true);

    try {
      await salvaPresenza(
        allenamentoRiferimento,
        giustificazioneAperta.giocatore.id,
        "AG",
        // Campo facoltativo: vuoto significa "assenza giustificata senza
        // motivo scritto", non va salvata una stringa vuota.
        giustificazioneAperta.testo.trim() || null,
      );

      setGiustificazioneAperta(null);
    } finally {
      setSalvandoGiustificazione(false);
    }
  }

  const titoloSeduta =
    allenamentiDelGiorno
      .map((a) => a.tipo_allenamento || a.titolo || "Seduta")
      .join(" + ") || "Nessuna seduta";

  async function salvaAppello(
    modifiche: { giocatoreId: string; stato: StatoPresenza | null }[],
  ) {
    if (!allenamentoRiferimento) return;
    // In sequenza: poche decine di righe, e l'ordine resta prevedibile.
    for (const m of modifiche) {
      if (m.stato) {
        await salvaPresenza(allenamentoRiferimento, m.giocatoreId, m.stato);
      } else {
        await eliminaPresenza(allenamentoRiferimento.id, m.giocatoreId);
      }
    }
  }

  return (
    <>
    {/* Telefono: appello a tutto schermo, usabile con una mano. */}
    <div className="fixed inset-0 z-[60] sm:hidden">
      <AppelloMobile
        titoloSeduta={titoloSeduta}
        data={data}
        dateDisponibili={dateConSeduta}
        onCambiaData={setData}
        formattaData={formattaData}
        giocatori={allenamentoRiferimento ? giocatori : []}
        statoSalvato={(id) =>
          allenamentoRiferimento ? statoGiocatore(allenamentoRiferimento.id, id) : undefined
        }
        etichettaStato={(st) => statiPresenza.find((x) => x.sigla === st)?.label ?? st}
        modificabile={isAdmin && !!allenamentoRiferimento}
        onSalva={salvaAppello}
        onChiudi={onClose}
      />
    </div>
    <div
      className="relative hidden max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-2xl border bg-zinc-950 shadow-2xl sm:block"
      style={{ borderColor: "color-mix(in srgb, var(--club) 33%, transparent)" }}
    >
      <div className="flex items-center justify-between border-b border-zinc-800 p-5">
        <div>
          <h2 className="text-xl font-bold text-white">Registra presenze</h2>
          <p className="text-sm text-zinc-400">
            Scegli la data e segna le presenze della giornata.
          </p>
        </div>

        <button
          onClick={onClose}
          className="rounded-xl bg-zinc-900 p-2 text-zinc-400 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-4 border-b border-zinc-800 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)] sm:items-start">
          <div className="min-w-0">
            <label className="mb-2 block text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">
              Data
            </label>

            <DateInput
              value={data}
              onChange={setData}
              inputClassName="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm font-semibold text-white focus:outline-none"
            />
          </div>

          <div className="min-w-0">
            <label className="mb-2 block text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">
              Allenamenti individuati
              {data ? ` il ${formattaData(data)}` : ""}
            </label>

            {allenamentiDelGiorno.length === 0 ? (
              <p className="text-sm text-zinc-500">
                {data
                  ? "Nessun allenamento registrato in questa data."
                  : "Scegli una data per vedere le sedute di quel giorno."}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {allenamentiDelGiorno.map((allenamento) => {
                  const orario = [allenamento.ora_inizio, allenamento.ora_fine]
                    .filter(Boolean)
                    .map((valore) => (valore as string).slice(0, 5))
                    .join(" - ");

                  return (
                    <span
                      key={allenamento.id}
                      className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold text-pure-white"
                      style={{
                        borderColor: "color-mix(in srgb, var(--club) 33%, transparent)",
                        backgroundColor: "color-mix(in srgb, var(--club) 10%, transparent)",
                      }}
                    >
                      <Dumbbell className="h-3.5 w-3.5 shrink-0" />

                      <span className="truncate">
                        {allenamento.tipo_allenamento ||
                          allenamento.titolo ||
                          "Seduta"}
                      </span>

                      {orario && (
                        <span className="flex items-center gap-1 text-zinc-400">
                          <Clock className="h-3 w-3 shrink-0" />
                          {orario}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {dateConSeduta.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-600">Ultime sedute:</span>

            {dateConSeduta.slice(0, 5).map((giorno) => {
              const attiva = giorno === data;

              return (
                <button
                  key={giorno}
                  type="button"
                  onClick={() => setData(giorno)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    attiva
                      ? "text-white"
                      : "bg-zinc-900 text-zinc-400 hover:text-white"
                  }`}
                  style={attiva ? { backgroundColor: themeColor } : undefined}
                >
                  {formattaData(giorno)}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-zinc-600">
              Le presenze valgono per l&apos;intera giornata: usa PM, PP o P
              per indicare a quali sedute il giocatore ha partecipato.
            </p>

            {data && (
              <p className="text-xs font-semibold text-zinc-500">
                {registrateNelGiorno === 0
                  ? "Nessuna presenza registrata in questa data: la giornata non compare nei report."
                  : `${registrateNelGiorno} presenze registrate in questa data.`}
              </p>
            )}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={confermaEliminaGiornata}
              disabled={registrateNelGiorno === 0 || eliminandoGiornata}
              title="Cancella tutte le presenze registrate in questa giornata"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-900/70 bg-red-950/30 px-4 py-2.5 text-sm font-bold text-red-300 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              {eliminandoGiornata
                ? "Eliminazione..."
                : "Ripulisci presenze giornata"}
            </button>
          )}
        </div>
      </div>

      <div className="max-h-[60vh] space-y-3 overflow-y-auto p-5">
        {!allenamentoRiferimento ? (
          <p className="text-zinc-400">
            Scegli una data in cui la squadra si e&apos; allenata per
            registrare le presenze.
          </p>
        ) : (
          <>
            {giocatori.map((giocatore) => {
              const statoAttivo = statoGiocatore(
                allenamentoRiferimento.id,
                giocatore.id,
              );

              return (
                <div
                  key={giocatore.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
                >
                  <div className="flex items-center gap-3">
                    {giocatore.foto_url ? (
                      <Image
                        src={urlImmagine(giocatore.foto_url, 400)}
                        alt={`${giocatore.nome} ${giocatore.cognome}`}
                        width={48}
                        height={48}
                        className="h-12 w-12 rounded-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold text-pure-white"
                        style={{ backgroundColor: "color-mix(in srgb, var(--club) 40%, transparent)" }}
                      >
                        {giocatore.nome.charAt(0)}
                        {giocatore.cognome.charAt(0)}
                      </div>
                    )}

                    <div>
                      <p className="font-semibold text-white">
                        {giocatore.nome} {giocatore.cognome}
                      </p>
                      <p className="text-sm text-zinc-500">
                        {statoAttivo
                          ? statiPresenza.find(
                              (stato) => stato.sigla === statoAttivo,
                            )?.label
                          : "Presenza non segnata"}
                      </p>

                      {/*
                        Con l'assenza giustificata mostriamo il motivo (o
                        il fatto che manchi) con una matita per aprirlo in
                        modifica: cliccare di nuovo "AG" cancellerebbe la
                        presenza, quindi serve un accesso separato.
                      */}
                      {statoAttivo === "AG" && (
                        <button
                          type="button"
                          onClick={() => apriGiustificazione(giocatore)}
                          disabled={!isAdmin}
                          className="mt-1 inline-flex max-w-xs items-center gap-1.5 text-left text-xs font-semibold text-amber-300/90 transition hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Pencil size={12} className="shrink-0" />
                          <span className="truncate">
                            {giustificazioneGiocatore(
                              allenamentoRiferimento.id,
                              giocatore.id,
                            ) || "Aggiungi la giustificazione"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                      {statiPresenza.map((stato) => {
                        const active = statoAttivo === stato.sigla;

                        return (
                          <button
                            key={stato.sigla}
                            onClick={() => {
                              if (active) {
                                eliminaPresenza(
                                  allenamentoRiferimento.id,
                                  giocatore.id,
                                );
                                return;
                              }

                              // L'assenza giustificata passa dal popup:
                              // il salvataggio avviene alla conferma.
                              if (stato.sigla === "AG") {
                                apriGiustificazione(giocatore);
                                return;
                              }

                              salvaPresenza(
                                allenamentoRiferimento,
                                giocatore.id,
                                stato.sigla,
                              );
                            }}
                            className={`flex h-10 w-full items-center justify-center rounded-xl border px-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 sm:w-10 ${
                              active
                                ? coloreStato[stato.sigla]
                                : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white"
                            }`}
                            style={
                              !active
                                ? { borderColor: `${themeColor}33` }
                                : undefined
                            }
                            title={stato.label}
                          >
                            <span className="shrink-0">{stato.sigla}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {giocatori.length === 0 && (
              <p className="text-zinc-400">
                Nessun giocatore trovato per la squadra selezionata.
              </p>
            )}
          </>
        )}
      </div>

      {/* POPUP GIUSTIFICAZIONE ASSENZA */}
      {giustificazioneAperta && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4">
          <div
            className="w-full max-w-md rounded-2xl border bg-zinc-950 shadow-2xl"
            style={{ borderColor: "color-mix(in srgb, var(--club) 33%, transparent)" }}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 p-5">
              <h3 className="text-lg font-bold text-white">
                Assenza giustificata
              </h3>

              <button
                onClick={() => setGiustificazioneAperta(null)}
                className="text-zinc-500 transition hover:text-white"
                aria-label="Chiudi"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-3">
                {giustificazioneAperta.giocatore.foto_url ? (
                  <Image
                    src={urlImmagine(giustificazioneAperta.giocatore.foto_url, 400)}
                    alt={`${giustificazioneAperta.giocatore.nome} ${giustificazioneAperta.giocatore.cognome}`}
                    width={56}
                    height={56}
                    className="h-14 w-14 rounded-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-14 w-14 items-center justify-center rounded-full text-base font-bold text-pure-white"
                    style={{ backgroundColor: "color-mix(in srgb, var(--club) 40%, transparent)" }}
                  >
                    {giustificazioneAperta.giocatore.nome.charAt(0)}
                    {giustificazioneAperta.giocatore.cognome.charAt(0)}
                  </div>
                )}

                <div>
                  <p className="text-lg font-bold text-white">
                    {giustificazioneAperta.giocatore.nome}{" "}
                    {giustificazioneAperta.giocatore.cognome}
                  </p>
                  <p className="text-sm text-zinc-500">
                    {formattaData(data)}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="giustificazione-assenza"
                  className="mb-2 block text-sm font-semibold text-zinc-300"
                >
                  Motivo dell&apos;assenza
                </label>

                <textarea
                  id="giustificazione-assenza"
                  rows={4}
                  autoFocus
                  value={giustificazioneAperta.testo}
                  onChange={(event) =>
                    setGiustificazioneAperta((corrente) =>
                      corrente
                        ? { ...corrente, testo: event.target.value }
                        : corrente,
                    )
                  }
                  placeholder="Es. visita medica, motivi di lavoro, impegno scolastico..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-600"
                />

                <p className="mt-2 text-xs text-zinc-500">
                  Puoi lasciarlo vuoto e completarlo in un secondo momento.
                  Il motivo compare nel PDF delle presenze.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setGiustificazioneAperta(null)}
                  className="rounded-xl border border-zinc-800 px-4 py-2.5 text-sm font-bold text-zinc-300 transition hover:text-white"
                >
                  Annulla
                </button>

                <button
                  type="button"
                  onClick={confermaGiustificazione}
                  disabled={salvandoGiustificazione}
                  className="rounded-xl px-4 py-2.5 text-sm font-black text-on-club transition disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ backgroundColor: "var(--club)" }}
                >
                  {salvandoGiustificazione ? "Salvataggio..." : "Salva"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
