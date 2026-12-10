"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  Loader2,
  Upload,
  X,
} from "lucide-react";

import { AppCard } from "@/components/ui/AppCard";
import ImportaPalestraSezione from "@/components/allenamenti/ImportaPalestraSezione";
import { getClientUser, supabase } from "@/lib/supabase-client";
import { useToast } from "@/components/ui/Toast";
import {
  parseSeduteDaExcel,
  risolviDurataLavoro,
  type SedutaImportata,
  type LavoroImportato,
  type VoceDrillBank,
} from "@/lib/import-allenamento-excel";

type SedutaModificabile = SedutaImportata & {
  id: string;
  selezionata: boolean;
};

type Props = {
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  themeColor: string;
  isAdmin: boolean;
};

// Priorità del minutaggio (vedi risolviDurataLavoro in
// import-allenamento-excel.ts): Drill bank -> ripetizioni × minuti a
// ripetizione + recupero -> differenza di orario come ultima spiaggia.
function calcolaTempoTotaleImportato(lavoro: LavoroImportato): number {
  return risolviDurataLavoro(lavoro).minuti;
}

// Somma i tempo_totale dei lavori di una seduta deduplicando i gruppi
// "contemporaneo" (stazioni in parallelo contano una volta sola).
function calcolaDurataSeduta(seduta: SedutaImportata): number {
  const gruppiContati = new Set<string>();

  return seduta.lavori.reduce((totale, lavoro) => {
    if (lavoro.contemporaneo && lavoro.gruppo_contemporaneo) {
      if (gruppiContati.has(lavoro.gruppo_contemporaneo)) return totale;
      gruppiContati.add(lavoro.gruppo_contemporaneo);
    }

    return totale + calcolaTempoTotaleImportato(lavoro);
  }, 0);
}

function generaId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `seduta-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function ImportaAllenamentiModal({
  onClose,
  onSaved,
  themeColor,
  isAdmin,
}: Props) {
  const { showToast } = useToast();
  const [caricamentoFile, setCaricamentoFile] = useState(false);
  const [erroreFile, setErroreFile] = useState<string | null>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [sedute, setSedute] = useState<SedutaModificabile[] | null>(null);
  const [sedutaEspansa, setSedutaEspansa] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [drillBank, setDrillBank] = useState<VoceDrillBank[]>([]);
  const [tabAttiva, setTabAttiva] = useState<"sedute" | "drillbank">(
    "sedute"
  );

  // Che tipo di seduta si sta importando: il file di campo e quello di
  // palestra hanno formati diversi e vanno letti da parser diversi.
  const [tipoImport, setTipoImport] = useState<"allenamento" | "palestra">(
    "allenamento"
  );

  const [filePalestraCaricato, setFilePalestraCaricato] = useState(false);

  async function handleFile(file: File) {
    setErroreFile(null);
    setCaricamentoFile(true);

    try {
      const buffer = await file.arrayBuffer();
      const risultato = parseSeduteDaExcel(buffer);

      if (risultato.sedute.length === 0) {
        setErroreFile(
          "Non è stata trovata nessuna seduta nel file. Verifica che il formato corrisponda al modello atteso."
        );
        setAvvisi(risultato.avvisi);
        return;
      }

      setSedute(
        risultato.sedute.map((seduta) => ({
          ...seduta,
          id: generaId(),
          selezionata: true,
        }))
      );
      setDrillBank(risultato.drillBank);
      setAvvisi(risultato.avvisi);
      setSedutaEspansa(null);
      setTabAttiva("sedute");
    } catch (error) {
      console.error("Errore lettura file Excel:", error);
      setErroreFile(
        "Non è stato possibile leggere questo file. Verifica che sia un .xlsx valido."
      );
    } finally {
      setCaricamentoFile(false);
    }
  }

  function aggiornaSeduta(
    id: string,
    campo: keyof SedutaModificabile,
    valore: unknown
  ) {
    setSedute((prev) =>
      prev
        ? prev.map((s) => (s.id === id ? { ...s, [campo]: valore } : s))
        : prev
    );
  }

  function ricominciaDaCapo() {
    setSedute(null);
    setDrillBank([]);
    setAvvisi([]);
    setErroreFile(null);
  }

  const seduteSelezionate = (sedute ?? []).filter((s) => s.selezionata);

  async function importaSedute() {
    if (!isAdmin) {
      showToast({
        type: "error",
        message: "Non hai i permessi per importare allenamenti.",
      });
      return;
    }

    if (seduteSelezionate.length === 0) {
      showToast({
        type: "error",
        message: "Seleziona almeno una seduta da importare.",
      });
      return;
    }

    setSalvando(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await getClientUser();

      if (userError || !user) throw new Error("Utente non autenticato.");

      const { data: profilo, error: profiloError } = await supabase
        .from("profili")
        .select("last_club_id, last_squadra_id")
        .eq("auth_user_id", user.id)
        .single();

      if (profiloError || !profilo?.last_club_id) {
        throw new Error("Nessun club selezionato.");
      }

      if (!profilo.last_squadra_id) {
        throw new Error("Nessuna squadra selezionata.");
      }

      let drillBankSalvate = 0;
      let erroreDrillBank: string | null = null;

      if (drillBank.length > 0) {
        try {
          const codici = drillBank.map((voce) => voce.codice);

          const { data: esistenti, error: esistentiError } = await supabase
            .from("drill_bank")
            .select("id, codice")
            .eq("club_id", profilo.last_club_id)
            .in("codice", codici);

          if (esistentiError) throw esistentiError;

          const mappaEsistenti = new Map(
            (esistenti ?? []).map((riga) => [riga.codice, riga.id as string])
          );

          const daInserire: Record<string, unknown>[] = [];
          const daAggiornare: { id: string; valori: Record<string, unknown> }[] =
            [];

          for (const voce of drillBank) {
            const valori = {
              nome: voce.nome,
              sezione: voce.categoria,
              descrizione: voce.organizzazione,
              codice: voce.codice,
              tempo_totale: voce.durataMinuti,
              spazio: voce.spazio,
              materiale: voce.materiale,
              punti_chiave_coaching: voce.puntiChiaveCoaching,
              progressione: voce.progressione,
              riferimento_gps: voce.riferimentoGps,
              perche_serve: voce.percheServe,
            };

            const idEsistente = mappaEsistenti.get(voce.codice);
            if (idEsistente) {
              daAggiornare.push({ id: idEsistente, valori });
            } else {
              daInserire.push({
                ...valori,
                club_id: profilo.last_club_id,
                created_by: user.id,
              });
            }
          }

          if (daInserire.length > 0) {
            const { error: insertError } = await supabase
              .from("drill_bank")
              .insert(daInserire);
            if (insertError) throw insertError;
          }

          for (const { id, valori } of daAggiornare) {
            const { error: updateError } = await supabase
              .from("drill_bank")
              .update({ ...valori, updated_at: new Date().toISOString() })
              .eq("id", id);
            if (updateError) throw updateError;
          }

          drillBankSalvate = daInserire.length + daAggiornare.length;
        } catch (error) {
          console.error("Errore salvataggio Drill bank:", error);
          erroreDrillBank =
            error instanceof Error
              ? error.message
              : typeof error === "object" && error && "message" in error
                ? String((error as { message: unknown }).message)
                : "Errore durante il salvataggio del Drill bank.";
        }
      }

      let importate = 0;
      const errori: string[] = [];

      for (const seduta of seduteSelezionate) {
        try {
          const speciale = (lavoro: LavoroImportato) =>
            lavoro.sezione === "H2O" || lavoro.sezione === "CAMBIO";

          const lavoriDaSalvare = seduta.lavori.map((lavoro) => ({
            sezione: lavoro.sezione,
            descrizione: lavoro.descrizione,
            obbiettivo: null as string | null,
            obbiettivo_tag: null as string | null,
            rango: lavoro.rango,
            immagine_lavoro: null as string | null,
            tempo_lavoro: speciale(lavoro) ? null : lavoro.tempo_lavoro,
            ripetizione: speciale(lavoro) ? null : lavoro.ripetizione,
            tempo_recupero: speciale(lavoro) ? null : lavoro.tempo_recupero,
            tempo_totale: calcolaTempoTotaleImportato(lavoro),
            contemporaneo: lavoro.contemporaneo,
            gruppo_contemporaneo: lavoro.gruppo_contemporaneo,
            codice: lavoro.codice,
            spazio: lavoro.spazio,
            materiale: lavoro.materiale,
            punti_chiave_coaching: lavoro.punti_chiave_coaching,
            progressione: lavoro.progressione,
            riferimento_gps: lavoro.riferimento_gps,
            perche_serve: lavoro.perche_serve,
          }));

          const durataMinuti = calcolaDurataSeduta(seduta);

          // .limit(1) prima di .maybeSingle(): se per qualche motivo
          // esistessero già più righe corrispondenti (es. doppioni storici),
          // evita che la query vada in errore "multiple rows returned" e
          // blocchi l'import di questa seduta.
          const { data: allenamentoEsistente, error: checkError } =
            await supabase
              .from("allenamenti")
              .select("id")
              .eq("club_id", profilo.last_club_id)
              .eq("squadra_id", profilo.last_squadra_id)
              .eq("data_allenamento", seduta.data_allenamento)
              .eq("tipo_allenamento", seduta.tipo_allenamento)
              .limit(1)
              .maybeSingle();

          if (checkError) throw checkError;

          let allenamentoId: string;

          if (!allenamentoEsistente) {
            const { data: nuovoAllenamento, error: allenamentoError } =
              await supabase
                .from("allenamenti")
                .insert({
                  club_id: profilo.last_club_id,
                  squadra_id: profilo.last_squadra_id,
                  titolo: seduta.titolo,
                  data_allenamento: seduta.data_allenamento,
                  tipo_allenamento: seduta.tipo_allenamento,
                  ora_inizio: seduta.ora_inizio,
                  ora_fine: seduta.ora_fine,
                  durata_minuti: durataMinuti,
                  stato: "bozza",
                  created_by: user.id,
                })
                .select("id")
                .single();

            if (allenamentoError) throw allenamentoError;
            if (!nuovoAllenamento?.id) {
              throw new Error("Errore nella creazione dell'allenamento.");
            }

            allenamentoId = nuovoAllenamento.id;

            // Nessuna presenza pre-inserita: le presenze sono giornaliere
            // (presenze_giornaliere) e si creano solo quando lo staff le
            // registra. Le assenze si deducono dalla rosa attiva in fase
            // di calcolo.
          } else {
            // Seduta già presente: aggiorniamo i campi con i valori freschi
            // del file (non sommiamo) e sostituiamo per intero i lavori,
            // così eventuali modifiche fatte nell'Excel (o una correzione
            // di un import precedente) si riflettono correttamente invece
            // di accumularsi ad ogni reimport.
            allenamentoId = allenamentoEsistente.id;

            const { error: deleteLavoriError } = await supabase
              .from("lavori_allenamento")
              .delete()
              .eq("allenamento_id", allenamentoId);

            if (deleteLavoriError) throw deleteLavoriError;

            // Supabase non segnala errore se le RLS bloccano la DELETE
            // senza permessi sufficienti: la query "riesce" ma non
            // cancella nulla. Verifichiamo che i lavori vecchi siano
            // davvero spariti, altrimenti l'insert successivo li
            // raddoppierebbe silenziosamente ad ogni reimport.
            const { count: rimasti, error: verificaError } = await supabase
              .from("lavori_allenamento")
              .select("id", { count: "exact", head: true })
              .eq("allenamento_id", allenamentoId);

            if (verificaError) throw verificaError;

            if ((rimasti ?? 0) > 0) {
              throw new Error(
                `Impossibile sostituire i lavori esistenti: ${rimasti} lavori vecchi non cancellati (probabile permesso mancante sulla cancellazione). Import di questa seduta annullato per non duplicare.`
              );
            }

            const { error: updateError } = await supabase
              .from("allenamenti")
              .update({
                titolo: seduta.titolo,
                ora_inizio: seduta.ora_inizio,
                ora_fine: seduta.ora_fine,
                durata_minuti: durataMinuti,
                updated_at: new Date().toISOString(),
              })
              .eq("id", allenamentoId);

            if (updateError) throw updateError;
          }

          if (lavoriDaSalvare.length > 0) {
            const { error: lavoriError } = await supabase
              .from("lavori_allenamento")
              .insert(
                lavoriDaSalvare.map((lavoro, index) => ({
                  ...lavoro,
                  allenamento_id: allenamentoId,
                  ordine: index + 1,
                }))
              );

            if (lavoriError) throw lavoriError;
          }

          importate += 1;
        } catch (error) {
          console.error(
            `Errore import seduta ${seduta.data_allenamento}:`,
            error
          );
          const dettaglio =
            error instanceof Error
              ? error.message
              : typeof error === "object" && error && "message" in error
                ? String((error as { message: unknown }).message)
                : "errore sconosciuto";
          errori.push(
            `${seduta.titolo} (${seduta.data_allenamento}): ${dettaglio}`
          );
        }
      }

      if (importate > 0) {
        await onSaved();
      }

      const suffissoDrillBank = erroreDrillBank
        ? ` Drill bank non salvato: ${erroreDrillBank}`
        : drillBankSalvate > 0
          ? ` Drill bank aggiornato (${drillBankSalvate} voci).`
          : "";

      if (errori.length === 0) {
        showToast({
          type: erroreDrillBank ? "info" : "success",
          message: `${importate} sedute importate correttamente.${suffissoDrillBank}`,
        });
        onClose();
      } else {
        showToast({
          type: importate > 0 ? "success" : "error",
          message:
            (importate > 0
              ? `${importate} sedute importate. Errore su: ${errori.join(", ")}.`
              : `Import fallito per tutte le sedute selezionate: ${errori.join(", ")}.`) +
            suffissoDrillBank,
        });
      }
    } catch (error) {
      console.error("Errore import Excel:", error);
      showToast({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Errore durante l'importazione.",
      });
    } finally {
      setSalvando(false);
    }
  }

  const puoCambiareTipo =
    tipoImport === "allenamento" ? !sedute : !filePalestraCaricato;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4 sm:gap-6 sm:pb-6">
        <div>
          <h2 className="text-2xl font-black text-white sm:text-3xl">
            Importa da Excel
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            {tipoImport === "allenamento"
              ? "Carica un file con la programmazione della settimana: leggiamo le sedute e te le mostriamo in anteprima prima di salvarle."
              : "Carica il file della palestra: leggiamo gli esercizi gruppo per gruppo e te li mostriamo in anteprima prima di salvarli."}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-xl border border-white/10 p-2.5 text-zinc-400 transition hover:bg-white/5 hover:text-white sm:p-3"
        >
          <X size={20} />
        </button>
      </div>

      {/* CHE COSA SI STA IMPORTANDO */}
      {puoCambiareTipo && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              {
                valore: "allenamento" as const,
                icona: CalendarRange,
                titolo: "Allenamento",
                testo: "Microciclo settimanale con le sedute in campo.",
              },
              {
                valore: "palestra" as const,
                icona: Dumbbell,
                titolo: "Palestra",
                testo: "Un foglio per gruppo con serie, rep, RPE e carico.",
              },
            ]
          ).map((opzione) => {
            const attivo = tipoImport === opzione.valore;
            const Icona = opzione.icona;

            return (
              <button
                key={opzione.valore}
                type="button"
                onClick={() => setTipoImport(opzione.valore)}
                className="rounded-2xl border p-4 text-left transition"
                style={{
                  borderColor: attivo ? themeColor : "#27272a",
                  backgroundColor: attivo ? "color-mix(in srgb, var(--club) 9%, transparent)" : "transparent",
                }}
              >
                <Icona
                  className="h-5 w-5"
                  style={{ color: attivo ? themeColor : "#a1a1aa" }}
                />

                <p className="mt-2 font-black text-white">{opzione.titolo}</p>

                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  {opzione.testo}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {tipoImport === "palestra" ? (
        <ImportaPalestraSezione
          onClose={onClose}
          onSaved={onSaved}
          themeColor={themeColor}
          isAdmin={isAdmin}
          onFileCaricato={setFilePalestraCaricato}
        />
      ) : !sedute ? (
        <AppCard>
          <label className="flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-zinc-700 p-8 text-center transition hover:border-zinc-500">
            {caricamentoFile ? (
              <Loader2 className="h-8 w-8 animate-spin text-zinc-400" />
            ) : (
              <Upload className="h-8 w-8 text-zinc-500" />
            )}

            <div>
              <p className="font-semibold text-white">
                {caricamentoFile
                  ? "Lettura del file in corso..."
                  : "Trascina qui il file oppure clicca per selezionarlo"}
              </p>
              <p className="mt-1 text-sm text-zinc-500">
                Formato .xlsx con la programmazione settimanale
              </p>
            </div>

            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              disabled={caricamentoFile}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
                e.target.value = "";
              }}
            />
          </label>

          {erroreFile && (
            <p className="mt-4 flex items-center gap-2 text-sm text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {erroreFile}
            </p>
          )}

          {avvisi.length > 0 && (
            <ul className="mt-4 ml-6 list-disc space-y-1 text-xs text-amber-300/80">
              {avvisi.slice(0, 8).map((avviso, i) => (
                <li key={i}>{avviso}</li>
              ))}
            </ul>
          )}
        </AppCard>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-zinc-400">
              Trovate{" "}
              <span className="font-semibold text-white">
                {sedute.length}
              </span>{" "}
              sedute — {seduteSelezionate.length} selezionate per l&apos;import.
              {drillBank.length > 0 && (
                <>
                  {" "}
                  Verranno salvate anche{" "}
                  <span className="font-semibold text-white">
                    {drillBank.length}
                  </span>{" "}
                  voci del Drill bank.
                </>
              )}
            </p>

            <button
              type="button"
              onClick={ricominciaDaCapo}
              className="text-sm font-semibold text-zinc-400 underline hover:text-white"
            >
              Scegli un altro file
            </button>
          </div>

          {avvisi.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              <p className="mb-2 flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                {avvisi.length} righe non riconosciute (ignorate)
              </p>

              <ul className="ml-6 list-disc space-y-1 text-xs text-amber-200/80">
                {avvisi.slice(0, 8).map((avviso, i) => (
                  <li key={i}>{avviso}</li>
                ))}
                {avvisi.length > 8 && <li>… e altre {avvisi.length - 8}.</li>}
              </ul>
            </div>
          )}

          <div className="flex gap-2 border-b border-white/10">
            <button
              type="button"
              onClick={() => setTabAttiva("sedute")}
              className={`rounded-t-xl px-4 py-2 text-sm font-bold transition ${
                tabAttiva === "sedute"
                  ? "text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
              style={
                tabAttiva === "sedute"
                  ? { borderBottom: `2px solid ${themeColor}` }
                  : undefined
              }
            >
              Sedute ({sedute.length})
            </button>

            <button
              type="button"
              onClick={() => setTabAttiva("drillbank")}
              className={`rounded-t-xl px-4 py-2 text-sm font-bold transition ${
                tabAttiva === "drillbank"
                  ? "text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
              style={
                tabAttiva === "drillbank"
                  ? { borderBottom: `2px solid ${themeColor}` }
                  : undefined
              }
            >
              Drill bank ({drillBank.length})
            </button>
          </div>

          {tabAttiva === "sedute" ? (
            <div className="space-y-3">
              {sedute.map((seduta) => (
                <SedutaPreviewCard
                  key={seduta.id}
                  seduta={seduta}
                  espansa={sedutaEspansa === seduta.id}
                  onToggleEspansa={() =>
                    setSedutaEspansa((prev) =>
                      prev === seduta.id ? null : seduta.id
                    )
                  }
                  onChange={(campo, valore) =>
                    aggiornaSeduta(seduta.id, campo, valore)
                  }
                  themeColor={themeColor}
                />
              ))}
            </div>
          ) : (
            <DrillBankPreview drillBank={drillBank} themeColor={themeColor} />
          )}
        </div>
      )}

      {sedute && (
        <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-4 sm:flex-row sm:justify-end sm:pt-6">
          <button
            type="button"
            onClick={onClose}
            disabled={salvando}
            className="rounded-2xl border border-white/10 px-5 py-3 text-sm font-bold text-zinc-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            Annulla
          </button>

          <button
            type="button"
            onClick={importaSedute}
            disabled={salvando || seduteSelezionate.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-black text-on-club transition hover:brightness-110 disabled:opacity-50"
            style={{
              backgroundColor: "var(--club)",
              boxShadow: `0 16px 36px color-mix(in srgb, var(--club) 22%, transparent)`,
            }}
          >
            {salvando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {salvando
              ? "Importazione..."
              : `Importa ${seduteSelezionate.length} sedute`}
          </button>
        </div>
      )}
    </div>
  );
}

function SedutaPreviewCard({
  seduta,
  espansa,
  onToggleEspansa,
  onChange,
  themeColor,
}: {
  seduta: SedutaModificabile;
  espansa: boolean;
  onToggleEspansa: () => void;
  onChange: (campo: keyof SedutaModificabile, valore: unknown) => void;
  themeColor: string;
}) {
  const durata = calcolaDurataSeduta(seduta);

  return (
    <div
      className={`overflow-hidden rounded-2xl border transition ${
        seduta.selezionata
          ? "border-zinc-700 bg-zinc-950"
          : "border-zinc-800 bg-zinc-950/40 opacity-60"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="flex flex-1 items-start gap-3">
          <input
            type="checkbox"
            checked={seduta.selezionata}
            onChange={(e) => onChange("selezionata", e.target.checked)}
            className="mt-1.5 h-4 w-4 shrink-0"
          />

          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                Titolo
              </label>
              <input
                type="text"
                value={seduta.titolo}
                onChange={(e) => onChange("titolo", e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-white outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                Data
              </label>
              <input
                type="date"
                value={seduta.data_allenamento}
                onChange={(e) => onChange("data_allenamento", e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-white outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                Tipo
              </label>
              <select
                value={seduta.tipo_allenamento}
                onChange={(e) => onChange("tipo_allenamento", e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-white outline-none"
              >
                <option value="Seduta Mattutina">Seduta Mattutina</option>
                <option value="Seduta Serale">Seduta Serale</option>
              </select>
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                  Inizio
                </label>
                <input
                  type="time"
                  value={seduta.ora_inizio ?? ""}
                  onChange={(e) => onChange("ora_inizio", e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-white outline-none"
                />
              </div>

              <div className="flex-1">
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                  Fine
                </label>
                <input
                  type="time"
                  value={seduta.ora_fine ?? ""}
                  onChange={(e) => onChange("ora_fine", e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-white outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="whitespace-nowrap text-xs text-zinc-500">
            {seduta.lavori.length} lavori · ~{durata} min
          </span>

          <button
            type="button"
            onClick={onToggleEspansa}
            className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:text-white"
          >
            <ChevronDown
              className={`h-4 w-4 transition ${espansa ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      {espansa && (
        <div className="overflow-x-auto border-t border-zinc-800 p-4">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead style={{ backgroundColor: "var(--club)" }}>
              <tr className="text-left text-white">
                <th className="border border-black/10 px-3 py-2 font-semibold">
                  Orario
                </th>
                <th className="border border-black/10 px-3 py-2 font-semibold">
                  Sezione
                </th>
                <th className="border border-black/10 px-3 py-2 font-semibold">
                  Rango
                </th>
                <th className="border border-black/10 px-3 py-2 font-semibold">
                  Drill
                </th>
                <th className="min-w-[220px] border border-black/10 px-3 py-2 font-semibold">
                  Descrizione
                </th>
                <th className="border border-black/10 px-3 py-2 text-right font-semibold">
                  Rip.
                </th>
                <th className="border border-black/10 px-3 py-2 text-right font-semibold">
                  Tempo
                </th>
                <th className="border border-black/10 px-3 py-2 text-right font-semibold">
                  Rec.
                </th>
                <th className="border border-black/10 px-3 py-2 text-right font-semibold">
                  Totale
                </th>
              </tr>
            </thead>

            <tbody>
              {seduta.lavori.map((lavoro, index) => {
                const speciale =
                  lavoro.sezione === "H2O" || lavoro.sezione === "CAMBIO";

                return (
                  <tr
                    key={index}
                    className={index % 2 === 0 ? "bg-zinc-950" : "bg-zinc-900/40"}
                  >
                    <td className="border border-zinc-800 px-3 py-2 text-zinc-500">
                      {lavoro.orario_riferimento ?? "—"}
                    </td>

                    <td className="border border-zinc-800 bg-zinc-800/60 px-3 py-2 font-bold text-white">
                      {lavoro.sezione}
                      {lavoro.contemporaneo && (
                        <span className="ml-1 text-xs font-normal text-zinc-400">
                          (parallelo)
                        </span>
                      )}
                    </td>

                    <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                      {lavoro.rango ?? "—"}
                    </td>

                    <td className="border border-zinc-800 px-3 py-2 text-zinc-300">
                      {lavoro.titolo ?? "—"}
                      {lavoro.codice && (
                        <span className="ml-1 text-xs text-zinc-500">
                          ({lavoro.codice})
                        </span>
                      )}
                    </td>

                    <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                      {lavoro.descrizione ?? "—"}
                    </td>

                    <td className="border border-zinc-800 px-3 py-2 text-right text-zinc-400">
                      {lavoro.ripetizione ?? "—"}
                    </td>

                    <td className="border border-zinc-800 px-3 py-2 text-right text-zinc-400">
                      {lavoro.tempo_lavoro ?? "—"}
                    </td>

                    <td className="border border-zinc-800 px-3 py-2 text-right text-zinc-400">
                      {lavoro.tempo_recupero ?? "—"}
                    </td>

                    <td
                      className={`border border-zinc-800 px-3 py-2 text-right font-bold ${
                        speciale
                          ? "bg-sky-900/30 text-sky-200"
                          : "text-pure-white"
                      }`}
                    >
                      {calcolaTempoTotaleImportato(lavoro)} min
                      {(() => {
                        const { fonte } = risolviDurataLavoro(lavoro);
                        if (fonte === "drill_bank") {
                          return (
                            <span className="ml-1 text-xs font-normal text-emerald-400">
                              (drill bank)
                            </span>
                          );
                        }
                        if (fonte === "orario") {
                          return (
                            <span className="ml-1 text-xs font-normal text-amber-400">
                              (da orario)
                            </span>
                          );
                        }
                        return null;
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DrillBankPreview({
  drillBank,
  themeColor,
}: {
  drillBank: VoceDrillBank[];
  themeColor: string;
}) {
  if (drillBank.length === 0) {
    return (
      <AppCard>
        <p className="p-4 text-sm text-zinc-400">
          Nessun foglio &quot;Drill bank&quot; trovato nel file.
        </p>
      </AppCard>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-zinc-800">
      <table className="w-full min-w-[900px] border-collapse text-sm">
        <thead style={{ backgroundColor: "var(--club)" }}>
          <tr className="text-left text-white">
            <th className="border border-black/10 px-3 py-2 font-semibold">
              Codice
            </th>
            <th className="border border-black/10 px-3 py-2 font-semibold">
              Categoria
            </th>
            <th className="min-w-[160px] border border-black/10 px-3 py-2 font-semibold">
              Nome
            </th>
            <th className="border border-black/10 px-3 py-2 text-right font-semibold">
              Durata
            </th>
            <th className="border border-black/10 px-3 py-2 font-semibold">
              Spazio
            </th>
            <th className="border border-black/10 px-3 py-2 font-semibold">
              Materiale
            </th>
            <th className="min-w-[200px] border border-black/10 px-3 py-2 font-semibold">
              Organizzazione
            </th>
            <th className="min-w-[200px] border border-black/10 px-3 py-2 font-semibold">
              Punti chiave
            </th>
            <th className="min-w-[160px] border border-black/10 px-3 py-2 font-semibold">
              Progressione
            </th>
            <th className="border border-black/10 px-3 py-2 font-semibold">
              Rif. GPS
            </th>
            <th className="min-w-[200px] border border-black/10 px-3 py-2 font-semibold">
              Perché serve
            </th>
          </tr>
        </thead>

        <tbody>
          {drillBank.map((voce, index) => (
            <tr
              key={voce.codice}
              className={index % 2 === 0 ? "bg-zinc-950" : "bg-zinc-900/40"}
            >
              <td className="border border-zinc-800 bg-zinc-800/60 px-3 py-2 font-bold text-white">
                {voce.codice}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.categoria ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-300">
                {voce.nome ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-right font-bold text-white">
                {voce.durataMinuti != null ? `${voce.durataMinuti} min` : "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.spazio ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.materiale ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.organizzazione ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.puntiChiaveCoaching ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.progressione ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.riferimentoGps ?? "—"}
              </td>
              <td className="border border-zinc-800 px-3 py-2 text-zinc-400">
                {voce.percheServe ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
