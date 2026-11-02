
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Dumbbell,
  Loader2,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppCard } from "@/components/ui/AppCard";
import { supabase } from "@/lib/supabase-client";
import { fetchAllSupabaseRows } from "@/lib/fetch-all-supabase-rows";
import { etichettaUnitaTest, parseUnitaTest } from "@/lib/test-unita";

type Props = {
  clubId: string;
  squadraId: string | null;
  giocatoreId?: string | null;
  giocatoreIds?: string[];
  dataDa?: string;
  dataA?: string;
  coloreFlag: string;
};

type GiocatoreRelation = {
  id: string;
  nome: string;
  cognome: string;
  foto_url: string | null;
};

type TestRelation = {
  id: string;
  nome: string | null;
  unita_misura: string | null;
};

type SupabaseMisurazioneRow = {
  id: string;
  club_id: string;
  squadra_id: string | null;
  giocatore_id: string;
  test_id: string;
  data_test: string;
  valore: number | string;
  obiettivo: number | string | null;
  note: string | null;
  created_at: string;
  giocatori: GiocatoreRelation | GiocatoreRelation[] | null;
  test_atletici_forza: TestRelation | TestRelation[] | null;
};

type MisurazioneRow = {
  id: string;
  club_id: string;
  squadra_id: string | null;
  giocatore_id: string;
  test_id: string;
  data_test: string;
  valore: number;
  obiettivo: number | null;
  note: string | null;
  created_at: string;
  giocatore: GiocatoreRelation | null;
  test: TestRelation | null;
};

function normalizeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function firstRelation<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const [year, month, day] = value.split("-");

  if (!year || !month || !day) return value;

  return `${day}/${month}/${year}`;
}

function formatNumber(value: number | null | undefined, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }

  return new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

function getNomeGiocatore(row: MisurazioneRow) {
  if (!row.giocatore) return "Giocatore non trovato";

  return `${row.giocatore.nome} ${row.giocatore.cognome}`.trim();
}

export default function ReportTestClient({
  clubId,
  squadraId,
  giocatoreId = null,
  giocatoreIds = [],
  dataDa = "",
  dataA = "",
  coloreFlag,
}: Props) {
  const [rows, setRows] = useState<MisurazioneRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTestId, setSelectedTestId] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);

      try {
        let query = supabase
          .from("test_misurazioni")
          .select(`
            id,
            club_id,
            squadra_id,
            giocatore_id,
            test_id,
            data_test,
            valore,
            obiettivo,
            note,
            created_at,
            giocatori (
              id,
              nome,
              cognome,
              foto_url
            ),
            test_atletici_forza (
              id,
              nome,
              unita_misura
            )
          `)
          .eq("club_id", clubId);

        if (squadraId) {
          query = query.or(
            `squadra_id.eq.${squadraId},squadra_id.is.null`
          );
        }

        const filtroGiocatori =
          giocatoreIds.length > 0
            ? giocatoreIds
            : giocatoreId
              ? [giocatoreId]
              : null;

        if (filtroGiocatori) {
          query = query.in("giocatore_id", filtroGiocatori);
        }

        if (dataDa) {
          query = query.gte("data_test", dataDa);
        }

        if (dataA) {
          query = query.lte("data_test", dataA);
        }

        query = query
          .order("data_test", { ascending: false })
          .order("id", { ascending: true });

        const { data, error } = await fetchAllSupabaseRows(query);

        if (cancelled) return;

        if (error) {
          console.error(
            "Errore caricamento report test:",
            JSON.stringify(error, null, 2)
          );

          setRows([]);
          return;
        }

        const rawRows = (data ?? []) as unknown as SupabaseMisurazioneRow[];

        const normalizedRows: MisurazioneRow[] = rawRows
          .map((row) => {
            const valore = normalizeNumber(row.valore);

            if (valore === null) return null;

            return {
              id: row.id,
              club_id: row.club_id,
              squadra_id: row.squadra_id,
              giocatore_id: row.giocatore_id,
              test_id: row.test_id,
              data_test: row.data_test,
              valore,
              obiettivo: normalizeNumber(row.obiettivo),
              note: row.note,
              created_at: row.created_at,
              giocatore: firstRelation(row.giocatori),
              test: firstRelation(row.test_atletici_forza),
            };
          })
          .filter((row): row is MisurazioneRow => row !== null);

        setRows(normalizedRows);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [clubId, squadraId, giocatoreId, giocatoreIds.join(","), dataDa, dataA]);

  const tests = useMemo(() => {
    const map = new Map<string, { id: string; nome: string }>();

    for (const row of rows) {
      if (!row.test) continue;

      map.set(row.test.id, {
        id: row.test.id,
        nome: row.test.nome ?? "Test senza nome",
      });
    }

    return Array.from(map.values()).sort((a, b) =>
      a.nome.localeCompare(b.nome, "it")
    );
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (selectedTestId && row.test_id !== selectedTestId) {
        return false;
      }

      return true;
    });
  }, [rows, selectedTestId]);

  const stats = useMemo(() => {
    const totale = filteredRows.length;

    const media =
      totale > 0
        ? filteredRows.reduce((sum, row) => sum + row.valore, 0) / totale
        : null;

    const migliore =
      totale > 0
        ? filteredRows.reduce(
            (best, row) => (row.valore > best ? row.valore : best),
            filteredRows[0].valore
          )
        : null;

    const conObiettivo = filteredRows.filter((row) => row.obiettivo !== null);

    const obiettiviRaggiunti = conObiettivo.filter(
      (row) => row.obiettivo !== null && row.valore >= row.obiettivo
    ).length;

    return {
      totale,
      media,
      migliore,
      obiettiviRaggiunti,
      totaleConObiettivo: conObiettivo.length,
    };
  }, [filteredRows]);

  const matrice = useMemo(() => {
    const colonneMap = new Map<
      string,
      { chiave: string; data: string; testId: string; test: string; unita: string }
    >();
    const celle = new Map<string, number[]>();
    const giocatoriMap = new Map<string, GiocatoreRelation>();

    for (const row of filteredRows) {
      const testNome = row.test?.nome ?? "Test senza nome";
      const unitaRaw = row.test?.unita_misura ?? "";
      const unita = unitaRaw ? etichettaUnitaTest(unitaRaw) : "";
      const chiaveColonna = `${row.data_test}|${row.test_id}`;
      colonneMap.set(chiaveColonna, {
        chiave: chiaveColonna,
        data: row.data_test,
        testId: row.test_id,
        test: testNome,
        unita,
      });

      if (row.giocatore) giocatoriMap.set(row.giocatore_id, row.giocatore);

      const chiaveCella = `${row.giocatore_id}|${chiaveColonna}`;
      const valori = celle.get(chiaveCella) ?? [];
      valori.push(row.valore);
      celle.set(chiaveCella, valori);
    }

    const colonne = Array.from(colonneMap.values()).sort(
      (a, b) =>
        a.data.localeCompare(b.data) || a.test.localeCompare(b.test, "it")
    );
    const giocatori = Array.from(giocatoriMap.entries())
      .map(([id, giocatore]) => ({ id, giocatore }))
      .sort((a, b) => {
        const nomeA = `${a.giocatore.nome} ${a.giocatore.cognome}`.trim();
        const nomeB = `${b.giocatore.nome} ${b.giocatore.cognome}`.trim();

        return nomeA.localeCompare(
          nomeB,
          "it",
          { sensitivity: "base" }
        );
      });

    return { colonne, celle, giocatori };
  }, [filteredRows]);

  const trend = useMemo(() => {
    type Serie = {
      chiave: string;
      nome: string;
      tempo: boolean;
      valori: Map<string, number[]>;
    };

    const serieMap = new Map<string, Serie>();

    for (const row of filteredRows) {
      if (!row.giocatore) continue;

      const testNome = row.test?.nome ?? "Test senza nome";
      const chiave = `${row.giocatore_id}|${row.test_id}`;
      const serie = serieMap.get(chiave) ?? {
        chiave,
        nome: selectedTestId
          ? getNomeGiocatore(row)
          : `${getNomeGiocatore(row)} · ${testNome}`,
        tempo:
          parseUnitaTest(row.test?.unita_misura ?? "").categoria === "tempo",
        valori: new Map<string, number[]>(),
      };
      const valoriGiorno = serie.valori.get(row.data_test) ?? [];
      valoriGiorno.push(row.valore);
      serie.valori.set(row.data_test, valoriGiorno);
      serieMap.set(chiave, serie);
    }

    const serie = Array.from(serieMap.values()).map((item, indice) => {
      const valoriGiorno = Array.from(item.valori.entries())
        .map(([data, valori]) => ({
          data,
          valore:
            valori.reduce((somma, valore) => somma + valore, 0) /
            valori.length,
        }))
        .sort((a, b) => a.data.localeCompare(b.data));
      const iniziale = valoriGiorno[0]?.valore ?? 0;
      const scala =
        Math.abs(iniziale) ||
        Math.max(0, ...valoriGiorno.map((punto) => Math.abs(punto.valore))) ||
        1;

      return {
        key: `serie${indice}`,
        nome: item.nome,
        valori: new Map<string, number>(
          valoriGiorno.map(
            (punto): [string, number] => [
              punto.data,
              item.tempo
                ? ((iniziale - punto.valore) / scala) * 100
                : ((punto.valore - iniziale) / scala) * 100,
            ]
          )
        ),
      };
    });

    const date = Array.from(
      new Set(filteredRows.map((row) => row.data_test))
    ).sort((a, b) => a.localeCompare(b));
    const punti = date.map((data) => {
      const punto: Record<string, string | number | null> = {
        data,
        etichetta: formatDate(data).slice(0, 5),
      };
      for (const linea of serie) punto[linea.key] = linea.valori.get(data) ?? null;
      return punto;
    });

    return { serie, punti };
  }, [filteredRows, selectedTestId]);

  if (loading) {
    return (
      <AppCard>
        <div className="flex min-h-[280px] items-center justify-center">
          <Loader2 size={28} className="animate-spin text-zinc-500" />
        </div>
      </AppCard>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <AppCard>
          <div className="flex items-center gap-2 text-zinc-500">
            <Dumbbell size={16} />
            <span className="truncate text-[11px] font-black uppercase sm:text-xs">
              Misurazioni
            </span>
          </div>

          <div className="mt-2 text-xl font-black text-white sm:text-2xl">
            {stats.totale}
          </div>
        </AppCard>

        <AppCard>
          <div className="flex items-center gap-2 text-zinc-500">
            <Target size={16} />
            <span className="truncate text-[11px] font-black uppercase sm:text-xs">
              Media
            </span>
          </div>

          <div className="mt-2 text-xl font-black text-white sm:text-2xl">
            {formatNumber(stats.media)}
          </div>
        </AppCard>

        <AppCard>
          <div className="flex items-center gap-2 text-zinc-500">
            <TrendingUp size={16} />
            <span className="truncate text-[11px] font-black uppercase sm:text-xs">
              Migliore
            </span>
          </div>

          <div className="mt-2 text-xl font-black text-white sm:text-2xl">
            {formatNumber(stats.migliore)}
          </div>
        </AppCard>

        <AppCard>
          <div className="flex items-center gap-2 text-zinc-500">
            <Target size={16} />
            <span className="truncate text-[11px] font-black uppercase sm:text-xs">
              Obiettivi
            </span>
          </div>

          <div className="mt-2 text-xl font-black text-white sm:text-2xl">
            {stats.obiettiviRaggiunti}
            <span className="ml-1 text-sm text-zinc-500">
              / {stats.totaleConObiettivo}
            </span>
          </div>
        </AppCard>
      </div>

      <AppCard>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <select
            value={selectedTestId}
            onChange={(event) => setSelectedTestId(event.target.value)}
            className="h-[46px] w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm font-bold text-white outline-none transition focus:border-white/30"
          >
            <option value="">Tutti i test</option>

            {tests.map((test) => (
              <option key={test.id} value={test.id}>
                {test.nome}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSelectedTestId("")}
            className="h-[46px] rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-bold text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            Reset test
          </button>
        </div>
      </AppCard>

      <AppCard title="Andamento dei test">
        <p className="mb-4 text-xs text-zinc-500">
          Variazione percentuale dal primo valore filtrato. Un valore positivo
          indica miglioramento; per i test a tempo, un valore più basso è
          considerato migliore.
        </p>

        {trend.punti.length === 0 ? (
          <div className="flex h-72 items-center justify-center text-sm text-zinc-500">
            Nessun test disponibile per i filtri selezionati.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={trend.punti}
                margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
              >
                <CartesianGrid stroke="#27272a" strokeDasharray="4 4" />
                <XAxis
                  dataKey="etichetta"
                  tick={{ fill: "#a1a1aa", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tickFormatter={(value) => `${formatNumber(Number(value), 0)}%`}
                  tick={{ fill: "#a1a1aa", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                />
                <ReferenceLine y={0} stroke="#71717a" strokeDasharray="4 4" />
                <Tooltip
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.data
                      ? formatDate(String(payload[0].payload.data))
                      : ""
                  }
                  formatter={(value) =>
                    `${formatNumber(Number(value), 1)}%`
                  }
                  cursor={{ stroke: "#ffffff", strokeDasharray: "5 4" }}
                  contentStyle={{
                    background: "#18181b",
                    border: "1px solid #3f3f46",
                    borderRadius: 12,
                  }}
                  labelStyle={{ color: "#a1a1aa", fontWeight: 700 }}
                />
                {trend.serie.length > 1 && (
                  <Legend
                    wrapperStyle={{ color: "#a1a1aa", fontSize: 11 }}
                  />
                )}
                {trend.serie.map((serie, indice) => (
                  <Line
                    key={serie.key}
                    type="monotone"
                    dataKey={serie.key}
                    name={serie.nome}
                    stroke={[
                      coloreFlag,
                      "#38bdf8",
                      "#a78bfa",
                      "#f97316",
                      "#34d399",
                      "#f472b6",
                      "#facc15",
                    ][indice % 7]}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </AppCard>

      <AppCard title="Test per giocatore e giornata">
        {matrice.colonne.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Nessuna misurazione disponibile.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-max border-collapse">
              <thead>
                <tr className="bg-zinc-950">
                  <th className="sticky left-0 z-10 min-w-[190px] border-b border-white/10 bg-zinc-950 px-4 py-3 text-left text-xs font-black uppercase tracking-wide text-zinc-400">
                    Giocatore
                  </th>
                  {matrice.colonne.map((colonna) => (
                    <th
                      key={colonna.chiave}
                      className="min-w-[145px] border-b border-white/10 px-3 py-3 text-center"
                    >
                      <div className="text-xs font-black text-white">
                        {formatDate(colonna.data)}
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-zinc-400">
                        {colonna.test}
                      </div>
                      {colonna.unita && (
                        <div className="mt-0.5 text-[10px] text-zinc-600">
                          {colonna.unita}
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrice.giocatori.map(({ id, giocatore }) => (
                  <tr key={id} className="border-b border-white/5">
                    <th className="sticky left-0 z-10 bg-[#111113] px-4 py-3 text-left text-sm font-bold text-white">
                      {giocatore.nome} {giocatore.cognome}
                    </th>
                    {matrice.colonne.map((colonna) => {
                      const valori =
                        matrice.celle.get(`${id}|${colonna.chiave}`) ?? [];
                      return (
                        <td
                          key={colonna.chiave}
                          className="whitespace-nowrap px-3 py-3 text-center text-sm font-bold text-zinc-200"
                        >
                          {valori.length > 0
                            ? valori.map((valore) => formatNumber(valore)).join(" / ")
                            : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AppCard>

      <div className="hidden md:block">
        <AppCard title="Misurazioni Test">
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-[900px] border-collapse">
              <thead>
                <tr className="bg-zinc-950">
                  {[
                    "Data",
                    "Giocatore",
                    "Test",
                    "Valore",
                    "Obiettivo",
                    "Scostamento",
                    "Note",
                  ].map((header) => (
                    <th
                      key={header}
                      className="border-b border-white/10 px-4 py-4 text-left text-xs font-black uppercase tracking-wide text-zinc-400"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-16 text-center text-sm font-semibold text-zinc-500"
                    >
                      Nessuna misurazione disponibile.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const scostamento =
                      row.obiettivo !== null
                        ? row.valore - row.obiettivo
                        : null;

                    return (
                      <tr
                        key={row.id}
                        className="border-b border-white/5 transition hover:bg-white/[0.03]"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-sm font-bold text-white">
                          {formatDate(row.data_test)}
                        </td>

                        <td className="px-4 py-3 text-sm font-bold text-white">
                          {getNomeGiocatore(row)}
                        </td>

                        <td className="px-4 py-3 text-sm font-semibold text-zinc-300">
                          {row.test?.nome ?? "—"}
                        </td>

                        <td className="px-4 py-3 text-right text-sm font-black text-white">
                          {formatNumber(row.valore)}
                        </td>

                        <td className="px-4 py-3 text-right text-sm font-semibold text-zinc-300">
                          {formatNumber(row.obiettivo)}
                        </td>

                        <td
                          className="px-4 py-3 text-right text-sm font-black"
                          style={{
                            color:
                              scostamento !== null && scostamento >= 0
                                ? coloreFlag
                                : undefined,
                          }}
                        >
                          {scostamento === null
                            ? "—"
                            : `${scostamento > 0 ? "+" : ""}${formatNumber(
                                scostamento
                              )}`}
                        </td>

                        <td className="max-w-[280px] truncate px-4 py-3 text-sm font-semibold text-zinc-400">
                          {row.note ?? "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </AppCard>
      </div>

      <div className="space-y-3 md:hidden">
        {filteredRows.length === 0 ? (
          <AppCard>
            <div className="py-12 text-center text-sm font-semibold text-zinc-500">
              Nessuna misurazione disponibile.
            </div>
          </AppCard>
        ) : (
          filteredRows.map((row) => {
            const scostamento =
              row.obiettivo !== null ? row.valore - row.obiettivo : null;

            return (
              <AppCard key={row.id}>
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-black text-white">
                        {getNomeGiocatore(row)}
                      </div>

                      <div className="mt-1 truncate text-xs font-semibold text-zinc-500">
                        {row.test?.nome ?? "Test"}
                      </div>
                    </div>

                    <div className="shrink-0 text-xs font-bold text-zinc-500">
                      {formatDate(row.data_test)}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                      <div className="text-[10px] font-black uppercase text-zinc-600">
                        Valore
                      </div>

                      <div className="mt-1 text-sm font-black text-white">
                        {formatNumber(row.valore)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                      <div className="text-[10px] font-black uppercase text-zinc-600">
                        Obiettivo
                      </div>

                      <div className="mt-1 text-sm font-black text-white">
                        {formatNumber(row.obiettivo)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                      <div className="text-[10px] font-black uppercase text-zinc-600">
                        Delta
                      </div>

                      <div
                        className="mt-1 text-sm font-black"
                        style={{
                          color:
                            scostamento !== null && scostamento >= 0
                              ? coloreFlag
                              : undefined,
                        }}
                      >
                        {scostamento === null
                          ? "—"
                          : `${scostamento > 0 ? "+" : ""}${formatNumber(
                              scostamento
                            )}`}
                      </div>
                    </div>
                  </div>

                  {row.note && (
                    <div className="mt-3 border-t border-white/10 pt-3 text-xs font-semibold leading-relaxed text-zinc-400">
                      {row.note}
                    </div>
                  )}
                </div>
              </AppCard>
            );
          })
        )}
      </div>
    </div>
  );
}
