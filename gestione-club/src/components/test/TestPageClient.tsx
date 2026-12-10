"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ChevronDown,
  Loader2,
  Pencil,
  Plus,
  Settings2,
  Target,
  Trash2,
  TrendingUp,
  User,
} from "lucide-react";
import { AppCard } from "@/components/ui/AppCard";
import AggiungiTestModal, {
  type SessioneDaModificare,
} from "@/components/test/AggiungiTestModal";
import {
  eliminaMisurazione,
  eliminaMisurazioniTest,
} from "@/app/(dashboard)/test/actions";
import NuovoTipoTestModal from "@/components/test/NuovoTipoTestModal";
import GestisciTipiTestModal, {
  type TipoTestGestibile,
} from "@/components/test/GestisciTipiTestModal";
import TestSparkline from "@/components/test/TestSparkline";
import {
  etichettaUnitaTest,
  formattaValoreTest,
  unitaEffettivaTest,
} from "@/lib/test-unita";

type Club = {
  id: string;
  nome: string;
  colore_flag: string;
};

type Profilo = {
  id: string;
  last_club_id: string;
  last_squadra_id: string;
};

type TestPerformance = {
  id: string;
  club_id: string;
  nome: string;
  tipo_test: "atletica" | "forza";
  unita_misura: string;
  attivo: boolean;
};

type GiocatoreRelazione = {
  id: string;
  nome: string;
  cognome: string;
  foto_url: string | null;
};

type TestRelazione = {
  id: string;
  nome: string;
  tipo_test: "atletica" | "forza";
  unita_misura: string;
};

type Misurazione = {
  id: string;
  club_id: string;
  squadra_id: string;
  giocatore_id: string;
  test_id: string;
  data_test: string;
  valore: number;
  obiettivo: number | null;
  note: string | null;
  giocatori: GiocatoreRelazione | GiocatoreRelazione[] | null;
  test_atletici_forza: TestRelazione | TestRelazione[] | null;
};

type Props = {
  club: Club;
  profilo: Profilo;
  tests: TestPerformance[];
  misurazioni: Misurazione[];
  isAdmin: boolean;
};

function getSingle<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(date));
}

function calcolaPercentuale(
  valore: number,
  obiettivo: number | null,
  tipoTest: "atletica" | "forza"
) {
  if (!obiettivo || !valore) return null;

  if (tipoTest === "atletica") {
    return (obiettivo / valore) * 100;
  }

  return (valore / obiettivo) * 100;
}

function statoBadge(percentuale: number | null) {
  if (percentuale === null) {
    return {
      label: "Senza obiettivo",
      className: "bg-zinc-700/40 text-zinc-300",
    };
  }

  if (percentuale >= 100) {
    return {
      label: "Obiettivo raggiunto",
      className: "bg-emerald-500/15 text-emerald-300",
    };
  }

  if (percentuale >= 50) {
    return {
      label: "Almeno 50%",
      className: "bg-amber-500/15 text-amber-300",
    };
  }

  return {
    label: "Sotto 50%",
    className: "bg-red-500/15 text-red-300",
  };
}

export default function TestPageClient({
  club,
  tests,
  misurazioni,
  isAdmin,
}: Props) {
  const [openAggiungi, setOpenAggiungi] = useState(false);
  const [openNuovoTipo, setOpenNuovoTipo] = useState(false);
  const [openGestisciTipi, setOpenGestisciTipi] = useState(false);
  const [tipoTestDaModificare, setTipoTestDaModificare] =
    useState<TipoTestGestibile | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const [sessioneDaModificare, setSessioneDaModificare] =
    useState<SessioneDaModificare | null>(null);

  const [gruppoInEliminazione, setGruppoInEliminazione] = useState<
    string | null
  >(null);

  const [misurazioneInEliminazione, setMisurazioneInEliminazione] = useState<
    string | null
  >(null);

  const [erroreAzione, setErroreAzione] = useState<string | null>(null);
  const [isEliminando, startEliminazione] = useTransition();

  const coloreFlag = club.colore_flag || "#d71920";

  const misurazioniNormalizzate = useMemo(() => {
    return misurazioni.map((m) => {
      const test = getSingle(m.test_atletici_forza);
      return {
        ...m,
        giocatore: getSingle(m.giocatori),
        test: test
          ? {
              ...test,
              unita_misura: unitaEffettivaTest(
                test.nome,
                test.unita_misura
              ),
            }
          : null,
      };
    });
  }, [misurazioni]);

  const gruppi = useMemo(() => {
    const map = new Map<string, typeof misurazioniNormalizzate>();

    for (const misurazione of misurazioniNormalizzate) {
      if (!misurazione.test) continue;

      const key = `${misurazione.test_id}_${misurazione.data_test}`;

      if (!map.has(key)) {
        map.set(key, []);
      }

      map.get(key)?.push(misurazione);
    }

    return Array.from(map.entries()).map(([key, rows]) => {
      const first = rows[0];
      const test = first.test!;

      const raggiunto = rows.filter((row) => {
        const pct = calcolaPercentuale(
          Number(row.valore),
          row.obiettivo,
          test.tipo_test
        );

        return pct !== null && pct >= 100;
      }).length;

      const meta = rows.filter((row) => {
        const pct = calcolaPercentuale(
          Number(row.valore),
          row.obiettivo,
          test.tipo_test
        );

        return pct !== null && pct >= 50 && pct < 100;
      }).length;

      const sottoMeta = rows.filter((row) => {
        const pct = calcolaPercentuale(
          Number(row.valore),
          row.obiettivo,
          test.tipo_test
        );

        return pct !== null && pct < 50;
      }).length;

      return {
        key,
        test,
        data_test: first.data_test,
        rows,
        raggiunto,
        meta,
        sottoMeta,
      };
    });
  }, [misurazioniNormalizzate]);

  function storicoGiocatoreTest(giocatoreId: string, testId: string) {
    return misurazioniNormalizzate
      .filter(
        (m) => m.giocatore_id === giocatoreId && m.test_id === testId
      )
      .map((m) => ({
        data_test: m.data_test,
        valore: Number(m.valore),
      }));
  }

  function toggleGroup(key: string) {
    setOpenGroups((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? false),
    }));
  }

  function apriModifica(testId: string, dataTest: string) {
    setErroreAzione(null);
    setSessioneDaModificare({ test_id: testId, data_test: dataTest });
  }

  function chiudiModale() {
    setOpenAggiungi(false);
    setSessioneDaModificare(null);
  }

  function eliminaGruppo(
    key: string,
    testId: string,
    dataTest: string,
    nomeTest: string,
    numeroRighe: number
  ) {
    setErroreAzione(null);

    const conferma = window.confirm(
      `Vuoi eliminare "${nomeTest}" del ${formatDate(dataTest)} con tutte le ${numeroRighe} misurazioni? L'operazione non e' reversibile.`
    );

    if (!conferma) return;

    setGruppoInEliminazione(key);

    startEliminazione(async () => {
      try {
        await eliminaMisurazioniTest({
          test_id: testId,
          data_test: dataTest,
        });

        window.location.reload();
      } catch (error) {
        setErroreAzione(
          error instanceof Error
            ? error.message
            : "Errore durante l'eliminazione del test."
        );

        setGruppoInEliminazione(null);
      }
    });
  }

  /** Cancella il dato di un solo giocatore, per correggere un errore. */
  function eliminaSingola(
    misurazioneId: string,
    nomeCompleto: string,
    valore: string,
    nomeTest: string
  ) {
    setErroreAzione(null);

    const conferma = window.confirm(
      `Vuoi eliminare la misurazione di ${nomeCompleto} (${valore}) in "${nomeTest}"? L'operazione non e' reversibile.`
    );

    if (!conferma) return;

    setMisurazioneInEliminazione(misurazioneId);

    startEliminazione(async () => {
      try {
        await eliminaMisurazione(misurazioneId);

        window.location.reload();
      } catch (error) {
        setErroreAzione(
          error instanceof Error
            ? error.message
            : "Errore durante l'eliminazione della misurazione."
        );

        setMisurazioneInEliminazione(null);
      }
    });
  }

  return (
    <div className="w-full min-w-0 space-y-4 px-3 py-4 sm:space-y-6 sm:px-4 sm:py-5 lg:p-6">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate text-sm text-zinc-500">
            Club attivo:{" "}
            <span className="font-semibold text-zinc-300">{club.nome}</span>
          </p>

          <p className="mt-1 hidden text-xs text-zinc-600 sm:block">
            I dati usano profili.last_club_id e profili.last_squadra_id.
          </p>
        </div>

        {/* AZIONI */}
        {isAdmin && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:gap-3">
            <button
              type="button"
              onClick={() => setOpenGestisciTipi(true)}
              className="col-span-2 flex min-w-0 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-3 text-sm font-bold text-white transition hover:bg-white/5 sm:col-span-1 sm:px-5"
            >
              <Settings2 size={17} className="shrink-0" />
              Tipi e configurazioni
            </button>

            <button
              type="button"
              onClick={() => setOpenNuovoTipo(true)}
              className="flex min-w-0 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-3 text-sm font-bold text-white transition hover:bg-white/5 sm:px-5"
            >
              <Plus size={17} className="shrink-0" />

              <span className="truncate sm:hidden">Nuovo tipo</span>
              <span className="hidden sm:inline">Nuovo tipo test</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenAggiungi(true)}
              style={{ backgroundColor: "var(--club)" }}
              className="flex min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold text-white transition hover:opacity-90 sm:px-5"
            >
              <Plus size={17} className="shrink-0" />

              <span className="truncate sm:hidden">Aggiungi</span>
              <span className="hidden sm:inline">Aggiungi Test</span>
            </button>
          </div>
        )}
      </div>

      {erroreAzione && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-5 text-red-300">
          {erroreAzione}
        </div>
      )}

      {/* EMPTY STATE TEST */}
      {tests.length === 0 && (
        <AppCard>
          <div className="px-3 py-8 text-center sm:py-10">
            <p className="text-base font-bold text-white sm:text-lg">
              Nessun test configurato
            </p>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
              Crea prima Sprint, CMJ, Squat, Panca o qualsiasi altro test.
            </p>
          </div>
        </AppCard>
      )}

      {/* EMPTY STATE MISURAZIONI */}
      {gruppi.length === 0 && tests.length > 0 && (
        <AppCard>
          <div className="px-3 py-8 text-center sm:py-10">
            <p className="text-base font-bold text-white sm:text-lg">
              Nessuna misurazione presente
            </p>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
              Clicca su “Aggiungi Test” per inserire i dati.
            </p>
          </div>
        </AppCard>
      )}

      {/* GRUPPI */}
      <div className="space-y-3 sm:space-y-4">
        {gruppi.map((gruppo) => {
          const isOpen = openGroups[gruppo.key] ?? false;

          return (
            <AppCard key={gruppo.key} noPadding>
              {/* HEADER GRUPPO */}
              <div className="flex w-full min-w-0 items-center gap-2 px-4 py-4 sm:gap-3 sm:px-5">
                <button
                  type="button"
                  onClick={() => toggleGroup(gruppo.key)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-black text-white sm:text-lg">
                      {gruppo.test.nome}
                    </h2>

                    <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
                      {formatDate(gruppo.data_test)}
                      <span className="mx-1.5">·</span>
                      {gruppo.rows.length} atleti
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:hidden">
                      <span className="rounded-full bg-white/5 px-2 py-1 text-xs font-bold uppercase text-zinc-400">
                        {gruppo.test.tipo_test}
                      </span>

                      <span className="rounded-full bg-white/5 px-2 py-1 text-xs font-bold text-zinc-400">
                        {etichettaUnitaTest(gruppo.test.unita_misura)}
                      </span>
                    </div>

                    <p className="mt-1 hidden text-sm text-zinc-500 sm:block">
                      {gruppo.test.tipo_test} ·{" "}
                      {etichettaUnitaTest(gruppo.test.unita_misura)} ·{" "}
                      {gruppo.rows.length} atleti
                    </p>
                  </div>

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5">
                    <ChevronDown
                      size={20}
                      className={`text-zinc-400 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {isAdmin && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      title="Modifica le misurazioni"
                      aria-label="Modifica le misurazioni"
                      onClick={() =>
                        apriModifica(gruppo.test.id, gruppo.data_test)
                      }
                      className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
                    >
                      <Pencil size={17} />
                    </button>

                    <button
                      type="button"
                      title="Elimina il test salvato"
                      aria-label="Elimina il test salvato"
                      disabled={isEliminando}
                      onClick={() =>
                        eliminaGruppo(
                          gruppo.key,
                          gruppo.test.id,
                          gruppo.data_test,
                          gruppo.test.nome,
                          gruppo.rows.length
                        )
                      }
                      className="grid h-10 w-10 place-items-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {gruppoInEliminazione === gruppo.key ? (
                        <Loader2 className="animate-spin" size={17} />
                      ) : (
                        <Trash2 size={17} />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {isOpen && (
                <div className="border-t border-white/10">
                  {/* ================================================= */}
                  {/* MOBILE */}
                  {/* ================================================= */}
                  <div className="space-y-4 p-3 md:hidden">
                    {/* RIEPILOGO MOBILE */}
                    <div className="grid grid-cols-3 gap-2">
                      <div
                        className="min-w-0 rounded-xl border border-white/10 p-3"
                        style={{
                          borderColor: "color-mix(in srgb, var(--club) 40%, transparent)",
                          backgroundColor: "color-mix(in srgb, var(--club) 6%, transparent)",
                        }}
                      >
                        <p className="text-xs leading-4 text-zinc-500">
                          Raggiunto
                        </p>

                        <p className="mt-1 text-2xl font-black text-white">
                          {gruppo.raggiunto}
                        </p>
                      </div>

                      <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                        <p className="text-xs leading-4 text-zinc-500">
                          Almeno 50%
                        </p>

                        <p className="mt-1 text-2xl font-black text-amber-300">
                          {gruppo.meta}
                        </p>
                      </div>

                      <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                        <p className="text-xs leading-4 text-zinc-500">
                          Sotto 50%
                        </p>

                        <p className="mt-1 text-2xl font-black text-red-300">
                          {gruppo.sottoMeta}
                        </p>
                      </div>
                    </div>

                    {/* CARD GIOCATORI */}
                    <div className="space-y-3">
                      {gruppo.rows.map((row) => {
                        const giocatore = row.giocatore;

                        const percentuale = calcolaPercentuale(
                          Number(row.valore),
                          row.obiettivo,
                          gruppo.test.tipo_test
                        );

                        const badge = statoBadge(percentuale);

                        const storico = storicoGiocatoreTest(
                          row.giocatore_id,
                          row.test_id
                        );

                        return (
                          <div
                            key={row.id}
                            className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]"
                          >
                            {/* TOP GIOCATORE */}
                            <div className="flex min-w-0 items-start gap-3 p-4">
                              <div
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                                style={{
                                  backgroundColor: "color-mix(in srgb, var(--club) 9%, transparent)",
                                  color: "var(--club-ink)",
                                }}
                              >
                                <User size={19} />
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="truncate font-bold text-white">
                                  {giocatore
                                    ? `${giocatore.nome} ${giocatore.cognome}`
                                    : "Giocatore eliminato"}
                                </p>

                                {row.note ? (
                                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">
                                    {row.note}
                                  </p>
                                ) : (
                                  <p className="mt-1 text-xs text-zinc-600">
                                    Nessuna nota
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* VALORE / OBIETTIVO */}
                            <div className="grid grid-cols-2 border-y border-white/10">
                              <div className="min-w-0 border-r border-white/10 p-3">
                                <div className="flex items-center gap-1.5 text-zinc-500">
                                  <TrendingUp size={13} />

                                  <span className="text-xs font-bold uppercase tracking-wide">
                                    Valore
                                  </span>
                                </div>

                                <p className="mt-1.5 truncate text-base font-black text-white">
                                  {formattaValoreTest(
                                    Number(row.valore),
                                    gruppo.test.unita_misura
                                  )}
                                </p>
                              </div>

                              <div className="min-w-0 p-3">
                                <div className="flex items-center gap-1.5 text-zinc-500">
                                  <Target size={13} />

                                  <span className="text-xs font-bold uppercase tracking-wide">
                                    Obiettivo
                                  </span>
                                </div>

                                <p className="mt-1.5 truncate text-base font-black text-white">
                                  {row.obiettivo ? (
                                    <>
                                      {formattaValoreTest(
                                        row.obiettivo,
                                        gruppo.test.unita_misura
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-zinc-600">—</span>
                                  )}
                                </p>
                              </div>
                            </div>

                            {/* STORICO */}
                            <div className="p-4">
                              <div className="mb-3 flex items-center justify-between gap-3">
                                <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                                  Andamento storico
                                </p>

                                <span className="text-xs text-zinc-600">
                                  {storico.length} rilevazioni
                                </span>
                              </div>

                              <div className="min-h-[44px] w-full overflow-hidden">
                                <TestSparkline
                                  color={coloreFlag}
                                  points={storico}
                                />
                              </div>
                            </div>

                            {/* STATO */}
                            <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
                              <span
                                className={`inline-flex min-w-0 rounded-full px-3 py-1.5 text-xs font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>

                              {isAdmin && (
                                <button
                                  type="button"
                                  title="Elimina questa misurazione"
                                  aria-label="Elimina questa misurazione"
                                  disabled={isEliminando}
                                  onClick={() =>
                                    eliminaSingola(
                                      row.id,
                                      giocatore
                                        ? `${giocatore.nome} ${giocatore.cognome}`
                                        : "questo giocatore",
                                      formattaValoreTest(
                                        Number(row.valore),
                                        gruppo.test.unita_misura
                                      ),
                                      gruppo.test.nome
                                    )
                                  }
                                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                                >
                                  {misurazioneInEliminazione === row.id ? (
                                    <Loader2 className="animate-spin" size={15} />
                                  ) : (
                                    <Trash2 size={15} />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ================================================= */}
                  {/* DESKTOP / TABLET */}
                  {/* ================================================= */}
                  <div className="hidden gap-5 p-5 md:grid xl:grid-cols-[minmax(0,1fr)_260px]">
                    {/* TABELLA */}
                    <div className="min-w-0 overflow-hidden rounded-xl border border-white/10">
                      <div
                        className={`grid ${
                          isAdmin
                            ? "grid-cols-[1.3fr_0.7fr_0.7fr_1fr_0.8fr_44px]"
                            : "grid-cols-[1.3fr_0.7fr_0.7fr_1fr_0.8fr]"
                        } bg-white/5 px-4 py-3 text-xs font-bold uppercase tracking-wide text-zinc-500`}
                      >
                        <span>Giocatore</span>
                        <span>Valore</span>
                        <span>Obiettivo</span>
                        <span>Storico</span>
                        <span>Stato</span>
                        {isAdmin && <span className="sr-only">Azioni</span>}
                      </div>

                      {gruppo.rows.map((row) => {
                        const giocatore = row.giocatore;

                        const percentuale = calcolaPercentuale(
                          Number(row.valore),
                          row.obiettivo,
                          gruppo.test.tipo_test
                        );

                        const badge = statoBadge(percentuale);

                        return (
                          <div
                            key={row.id}
                            className={`grid ${
                              isAdmin
                                ? "grid-cols-[1.3fr_0.7fr_0.7fr_1fr_0.8fr_44px]"
                                : "grid-cols-[1.3fr_0.7fr_0.7fr_1fr_0.8fr]"
                            } items-center gap-3 border-t border-white/10 px-4 py-3`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold text-white">
                                {giocatore
                                  ? `${giocatore.nome} ${giocatore.cognome}`
                                  : "Giocatore eliminato"}
                              </p>

                              {row.note && (
                                <p className="truncate text-xs text-zinc-500">
                                  {row.note}
                                </p>
                              )}
                            </div>

                            <p className="text-sm font-bold text-white">
                              {formattaValoreTest(
                                Number(row.valore),
                                gruppo.test.unita_misura
                              )}
                            </p>

                            <p className="text-sm text-zinc-300">
                              {row.obiettivo
                                ? formattaValoreTest(
                                    row.obiettivo,
                                    gruppo.test.unita_misura
                                  )
                                : "-"}
                            </p>

                            <div className="min-w-0">
                              <TestSparkline
                                color={coloreFlag}
                                points={storicoGiocatoreTest(
                                  row.giocatore_id,
                                  row.test_id
                                )}
                              />
                            </div>

                            <span
                              className={`rounded-full px-3 py-1 text-center text-xs font-bold ${badge.className}`}
                            >
                              {badge.label}
                            </span>

                            {isAdmin && (
                              <button
                                type="button"
                                title="Elimina questa misurazione"
                                aria-label="Elimina questa misurazione"
                                disabled={isEliminando}
                                onClick={() =>
                                  eliminaSingola(
                                    row.id,
                                    giocatore
                                      ? `${giocatore.nome} ${giocatore.cognome}`
                                      : "questo giocatore",
                                    formattaValoreTest(
                                      Number(row.valore),
                                      gruppo.test.unita_misura
                                    ),
                                    gruppo.test.nome
                                  )
                                }
                                className="grid h-9 w-9 place-items-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                              >
                                {misurazioneInEliminazione === row.id ? (
                                  <Loader2 className="animate-spin" size={15} />
                                ) : (
                                  <Trash2 size={15} />
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* KPI DESKTOP */}
                    <div className="space-y-3">
                      <div
                        className="rounded-xl border border-white/10 p-4"
                        style={{
                          borderColor: "color-mix(in srgb, var(--club) 40%, transparent)",
                        }}
                      >
                        <p className="text-sm text-zinc-500">
                          Obiettivo raggiunto
                        </p>

                        <p className="mt-1 text-4xl font-black text-white">
                          {gruppo.raggiunto}
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 p-4">
                        <p className="text-sm text-zinc-500">
                          Almeno 50% obiettivo
                        </p>

                        <p className="mt-1 text-4xl font-black text-amber-300">
                          {gruppo.meta}
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 p-4">
                        <p className="text-sm text-zinc-500">
                          Sotto 50% obiettivo
                        </p>

                        <p className="mt-1 text-4xl font-black text-red-300">
                          {gruppo.sottoMeta}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </AppCard>
          );
        })}
      </div>

      <AggiungiTestModal
        open={openAggiungi || sessioneDaModificare !== null}
        onClose={chiudiModale}
        tests={tests}
        coloreFlag={coloreFlag}
        modifica={sessioneDaModificare}
      />

      <NuovoTipoTestModal
        open={openNuovoTipo || tipoTestDaModificare !== null}
        onClose={() => {
          setOpenNuovoTipo(false);
          setTipoTestDaModificare(null);
        }}
        coloreFlag={coloreFlag}
        testDaModificare={tipoTestDaModificare}
      />

      <GestisciTipiTestModal
        open={openGestisciTipi}
        tests={tests}
        onClose={() => setOpenGestisciTipi(false)}
        onEdit={(test) => {
          setOpenGestisciTipi(false);
          setTipoTestDaModificare(test);
        }}
      />
    </div>
  );
}
