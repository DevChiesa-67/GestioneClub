"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";

import { AppCard } from "@/components/ui/AppCard";
import { supabase } from "@/lib/supabase-client";
import {
  dateCatapultPerTipiSeduta,
  type TipoSedutaSingolo,
} from "@/lib/performance/catapult-filtri";
import { sceglieColoreSecondario } from "@/lib/colore-report";
import {
  LineaHover,
  PuntoHover,
  TooltipGrafico,
  formatValore,
  useHoverGrafico,
} from "@/components/charts/hover-grafico";

export type AcwrRow = {
  id: string;
  club_id: string;
  squadra_id: string | null;
  giocatore_id: string | null;
  data: string;
  player_load_giornaliero: number;
  acuto_media_7gg: number | null;
  cronico_media_28gg: number | null;
  acwr_media_mobile: number | null;
  acuto_ewma: number | null;
  cronico_ewma: number | null;
  acwr_ewma: number | null;
};

type AcwrParametriModello = {
  id: string;
  club_id: string;
  squadra_id: string | null;
  finestra_acuta_giorni: number;
  finestra_cronica_giorni: number;
  lambda_acuto_ewma: number;
  lambda_cronico_ewma: number;
  sotto_carico_max: number;
  zona_ottimale_min: number;
  zona_ottimale_max: number;
  attenzione_min: number;
  attenzione_max: number;
  rischio_elevato_min: number;
};

type Props = {
  mode: "chart" | "table";
  clubId: string;
  squadraId: string | null;
  giocatoreId?: string | null;
  giocatoreIds?: string[];
  dataDa?: string;
  dataA?: string;
  tipiSeduta?: TipoSedutaSingolo[];
  coloreFlag: string;
  giocatori?: Array<{
    id: string;
    nome: string | null;
    cognome: string | null;
  }>;
};

function formatDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function formatNumber(value: number | null, decimals = 1) {
  if (value === null || value === undefined) return "—";

  return new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatAcwr(value: number | null) {
  if (value === null || value === undefined) return "—";

  return new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/*
 * Colora un valore ACWR in base alle soglie del modello attivo per il
 * club/squadra (catapult_acwr_parametri_modello). Se il modello non è
 * configurato, usiamo soglie standard di letteratura come fallback
 * (0.8 / 1.3 / 1.5).
 */
function coloreZonaAcwr(
  value: number | null,
  parametri: AcwrParametriModello | null
): string | undefined {
  if (value === null || value === undefined) return undefined;

  const sottoCaricoMax = parametri?.sotto_carico_max ?? 0.8;
  const zonaOttimaleMax = parametri?.zona_ottimale_max ?? 1.3;
  const attenzioneMax = parametri?.attenzione_max ?? 1.5;

  if (value < sottoCaricoMax) return "#7dd3fc"; // sky-300, sotto-carico
  if (value <= zonaOttimaleMax) return "#6ee7b7"; // emerald-300, zona ottimale
  if (value <= attenzioneMax) return "#fcd34d"; // amber-300, attenzione
  return "#fca5a5"; // red-300, rischio elevato
}

type IntervalloAcwr = "4" | "8" | "stagione" | "filtri";

const OPZIONI_INTERVALLO: { chiave: IntervalloAcwr; label: string }[] = [
  { chiave: "4", label: "4 settimane" },
  { chiave: "8", label: "8 settimane" },
  { chiave: "stagione", label: "Stagione" },
  { chiave: "filtri", label: "Filtri pagina" },
];

function isoGiorniFa(giorni: number) {
  const d = new Date();
  d.setDate(d.getDate() - giorni);
  return d.toISOString().slice(0, 10);
}

/** Inizio stagione sportiva: 1 agosto. */
function inizioStagione() {
  const oggi = new Date();
  const anno = oggi.getMonth() >= 7 ? oggi.getFullYear() : oggi.getFullYear() - 1;
  return `${anno}-08-01`;
}

function rangeIntervallo(intervallo: IntervalloAcwr, dataDa: string, dataA: string) {
  if (intervallo === "4") return { da: isoGiorniFa(28), a: "" };
  if (intervallo === "8") return { da: isoGiorniFa(56), a: "" };
  if (intervallo === "stagione") return { da: inizioStagione(), a: "" };
  return { da: dataDa, a: dataA };
}

function lunedi(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/*
 * Il grafico mostra UNA linea: con più giocatori i valori dello stesso
 * giorno (o settimana) vengono mediati, invece di essere disegnati uno
 * dopo l'altro sulla stessa linea.
 */
function aggregaPerData(rows: AcwrRow[], settimanale: boolean): AcwrRow[] {
  const gruppi = new Map<string, { mm: number[]; ew: number[]; pl: number[] }>();
  for (const r of rows) {
    const chiave = settimanale ? lunedi(r.data) : r.data;
    const g = gruppi.get(chiave) ?? { mm: [], ew: [], pl: [] };
    if (r.acwr_media_mobile != null) g.mm.push(r.acwr_media_mobile);
    if (r.acwr_ewma != null) g.ew.push(r.acwr_ewma);
    g.pl.push(r.player_load_giornaliero);
    gruppi.set(chiave, g);
  }
  const media = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null);
  return Array.from(gruppi.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([data, g]) => ({
      id: data,
      club_id: "",
      squadra_id: null,
      giocatore_id: null,
      data,
      player_load_giornaliero: media(g.pl) ?? 0,
      acuto_media_7gg: null,
      cronico_media_28gg: null,
      acwr_media_mobile: media(g.mm),
      acuto_ewma: null,
      cronico_ewma: null,
      acwr_ewma: media(g.ew),
    }));
}

export function AcwrChart({
  rows: tutteLeRighe,
  coloreFlag,
  zonaMin = 0.8,
  zonaMax = 1.3,
  etichettaData = formatDate,
}: {
  rows: AcwrRow[];
  coloreFlag: string;
  zonaMin?: number;
  zonaMax?: number;
  etichettaData?: (data: string) => string;
}) {
  const coloreEwma = sceglieColoreSecondario(coloreFlag);

  /*
   * ZOOM: trascinando sul grafico si seleziona un intervallo da
   * ingrandire; i pulsanti Ingrandisci/Riduci/Reimposta fanno lo stesso
   * da tastiera e da telefono. Lo zoom è una finestra [inizio, fine]
   * sugli indici dei dati.
   */
  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const [trascinaDa, setTrascinaDa] = useState<number | null>(null);
  const [chiaveDati, setChiaveDati] = useState(tutteLeRighe);
  if (chiaveDati !== tutteLeRighe) {
    setChiaveDati(tutteLeRighe);
    setZoom(null);
  }
  const finestra: [number, number] = useMemo(
    () => zoom ?? [0, Math.max(0, tutteLeRighe.length - 1)],
    [zoom, tutteLeRighe.length]
  );
  const rows = useMemo(
    () => tutteLeRighe.slice(finestra[0], finestra[1] + 1),
    [tutteLeRighe, finestra]
  );

  function zoomIn() {
    const [a, b] = finestra;
    const ampiezza = b - a;
    if (ampiezza < 6) return;
    const nuova = Math.max(6, Math.round(ampiezza / 2));
    // ingrandisce verso i dati più recenti
    setZoom([b - nuova, b]);
  }

  function zoomOut() {
    const [a, b] = finestra;
    const ampiezza = Math.max(6, (b - a) * 2);
    const inizio = Math.max(0, b - ampiezza);
    if (inizio === 0 && b === tutteLeRighe.length - 1) setZoom(null);
    else setZoom([inizio, b]);
  }

  const width = 1200;
  const height = 430;

  const paddingLeft = 70;
  const paddingRight = 30;
  const paddingTop = 30;
  const paddingBottom = 90;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  const valori = rows.flatMap((row) => {
    const result: number[] = [];

    if (row.acwr_media_mobile !== null) result.push(row.acwr_media_mobile);
    if (row.acwr_ewma !== null) result.push(row.acwr_ewma);

    return result;
  });

  const minValue = valori.length > 0 ? Math.min(...valori) : 0.8;
  const maxValue = valori.length > 0 ? Math.max(...valori) : 1.2;

  const minY = Math.min(0.4, zonaMin - 0.2, Math.floor((minValue - 0.1) * 10) / 10);
  const maxY = Math.max(zonaMax + 0.2, Math.ceil((maxValue + 0.1) * 10) / 10);

  const xForIndex = useCallback(
    (index: number) => {
      if (rows.length <= 1) {
        return paddingLeft + chartWidth / 2;
      }

      return paddingLeft + (index / (rows.length - 1)) * chartWidth;
    },
    [rows.length, chartWidth]
  );

  const yForValue = useCallback(
    (value: number) => {
      const range = maxY - minY || 1;
      const normalized = (value - minY) / range;

      return paddingTop + chartHeight - normalized * chartHeight;
    },
    [maxY, minY, chartHeight]
  );

  const mediaMobileSegments = useMemo(() => {
    const segments: string[][] = [];
    let current: string[] = [];

    rows.forEach((row, index) => {
      if (row.acwr_media_mobile === null) {
        if (current.length > 0) {
          segments.push(current);
          current = [];
        }

        return;
      }

      current.push(`${xForIndex(index)},${yForValue(row.acwr_media_mobile)}`);
    });

    if (current.length > 0) segments.push(current);

    return segments;
  }, [rows, xForIndex, yForValue]);

  const ewmaSegments = useMemo(() => {
    const segments: string[][] = [];
    let current: string[] = [];

    rows.forEach((row, index) => {
      if (row.acwr_ewma === null) {
        if (current.length > 0) {
          segments.push(current);
          current = [];
        }

        return;
      }

      current.push(`${xForIndex(index)},${yForValue(row.acwr_ewma)}`);
    });

    if (current.length > 0) segments.push(current);

    return segments;
  }, [rows, xForIndex, yForValue]);

  const tickCount = 5;

  const yTicks = Array.from({ length: tickCount }, (_, index) => {
    return minY + ((maxY - minY) / (tickCount - 1)) * index;
  });

  const labelStep = Math.max(1, Math.ceil(rows.length / 14));

  /*
   * Hover: riga bianca verticale sul giorno sotto il cursore e riquadro
   * con la data e i due valori ACWR. Gli hook stanno prima del return
   * anticipato sul dataset vuoto, altrimenti cambierebbe il numero di
   * hook fra un render e l'altro.
   */
  const { ref, indice, handlers, proiettaX, larghezzaSvg } = useHoverGrafico({
    viewBoxWidth: width,
    left: paddingLeft,
    chartW: chartWidth,
    count: rows.length,
    modo: "punti",
  });

  if (rows.length === 0) {
    return (
      <div className="flex min-h-[360px] items-center justify-center text-sm font-semibold text-muted">
        Nessun dato ACWR disponibile.
      </div>
    );
  }

  const rigaAttiva = indice !== null ? rows[indice] : null;

  return (
    <div className="w-full">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className="mr-auto">
          {zoom ? "Zoom attivo" : "Trascina sul grafico per ingrandire un periodo"}
          {" · "}
          {etichettaData(rows[0].data)} – {etichettaData(rows[rows.length - 1].data)}
        </span>
        <button type="button" onClick={zoomIn} className="min-h-11 rounded-xl border border-line px-3 font-semibold text-ink hover:bg-raised">
          Ingrandisci
        </button>
        <button type="button" onClick={zoomOut} disabled={!zoom} className="min-h-11 rounded-xl border border-line px-3 font-semibold text-ink hover:bg-raised disabled:opacity-50">
          Riduci
        </button>
        <button type="button" onClick={() => setZoom(null)} disabled={!zoom} className="min-h-11 rounded-xl border border-line px-3 font-semibold text-ink hover:bg-raised disabled:opacity-50">
          Reimposta
        </button>
      </div>
    <div className="scrollbar-gestionale w-full overflow-x-auto">
      <div className="relative min-w-[900px]">
        <svg
          ref={ref}
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label="ACWR nel tempo"
          {...handlers}
          onMouseDown={() => setTrascinaDa(indice)}
          onMouseUp={() => {
            if (trascinaDa !== null && indice !== null && Math.abs(indice - trascinaDa) >= 2) {
              const a = finestra[0] + Math.min(trascinaDa, indice);
              const b = finestra[0] + Math.max(trascinaDa, indice);
              setZoom([a, b]);
            }
            setTrascinaDa(null);
          }}
          onMouseLeave={() => {
            handlers.onMouseLeave();
            setTrascinaDa(null);
          }}
          style={{ cursor: "crosshair", userSelect: "none" }}
        >
          {yTicks.map((tick) => {
            const y = yForValue(tick);

            return (
              <g key={tick}>
                <line
                  x1={paddingLeft}
                  x2={width - paddingRight}
                  y1={y}
                  y2={y}
                  stroke="var(--line)"
                  strokeWidth="1"
                />

                <text
                  x={paddingLeft - 14}
                  y={y + 5}
                  textAnchor="end"
                  fill="var(--muted)"
                  fontSize="18"
                >
                  {tick.toFixed(2).replace(".", ",")}
                </text>
              </g>
            );
          })}

          <line
            x1={paddingLeft}
            x2={paddingLeft}
            y1={paddingTop}
            y2={height - paddingBottom}
            stroke="var(--line-strong)"
          />

          <line
            x1={paddingLeft}
            x2={width - paddingRight}
            y1={height - paddingBottom}
            y2={height - paddingBottom}
            stroke="var(--line-strong)"
          />

          {/* Fascia ottimale */}
          {zonaMax > minY && zonaMin < maxY && (
            <g aria-hidden>
              <rect
                x={paddingLeft}
                width={chartWidth}
                y={yForValue(Math.min(zonaMax, maxY))}
                height={yForValue(Math.max(zonaMin, minY)) - yForValue(Math.min(zonaMax, maxY))}
                fill="var(--ok)"
                opacity={0.13}
              />
              <text
                x={paddingLeft + 10}
                y={yForValue(Math.max(zonaMin, minY)) - 10}
                fill="var(--ok)"
                fontSize="18"
                fontWeight={600}
              >
                {`Fascia ottimale ${formatAcwr(zonaMin)}–${formatAcwr(zonaMax)}`}
              </text>
            </g>
          )}

          {/* Selezione in corso per lo zoom */}
          {trascinaDa !== null && indice !== null && indice !== trascinaDa && (
            <rect
              x={Math.min(xForIndex(trascinaDa), xForIndex(indice))}
              width={Math.abs(xForIndex(indice) - xForIndex(trascinaDa))}
              y={paddingTop}
              height={chartHeight}
              fill="var(--club)"
              opacity={0.12}
            />
          )}

          {indice !== null && (
            <LineaHover
              x={xForIndex(indice)}
              top={paddingTop}
              bottom={height - paddingBottom}
            />
          )}

          {mediaMobileSegments.map((segment, index) => (
            <polyline
              key={`mobile-${index}`}
              points={segment.join(" ")}
              fill="none"
              stroke="var(--club-ink)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {ewmaSegments.map((segment, index) => (
            <polyline
              key={`ewma-${index}`}
              points={segment.join(" ")}
              fill="none"
              stroke={coloreEwma}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {rows.map((row, index) => {
            if (index % labelStep !== 0 && index !== rows.length - 1) {
              return null;
            }

            const x = xForIndex(index);

            return (
              <g
                key={row.id}
                transform={`translate(${x}, ${
                  height - paddingBottom + 20
                }) rotate(-45)`}
              >
                <text textAnchor="end" fill="var(--muted)" fontSize="18">
                  {etichettaData(row.data)}
                </text>
              </g>
            );
          })}

          {indice !== null &&
            rigaAttiva !== null &&
            rigaAttiva.acwr_media_mobile !== null && (
              <PuntoHover
                x={xForIndex(indice)}
                y={yForValue(rigaAttiva.acwr_media_mobile)}
                colore="var(--club-ink)"
              />
            )}

          {indice !== null &&
            rigaAttiva !== null &&
            rigaAttiva.acwr_ewma !== null && (
              <PuntoHover
                x={xForIndex(indice)}
                y={yForValue(rigaAttiva.acwr_ewma)}
                colore={coloreEwma}
              />
            )}
        </svg>

        {rigaAttiva && indice !== null && (
          <TooltipGrafico
            xPixel={proiettaX(xForIndex(indice))}
            larghezza={larghezzaSvg()}
            titolo={etichettaData(rigaAttiva.data)}
            voci={[
              {
                label: "Media mobile",
                valore: formatValore(rigaAttiva.acwr_media_mobile),
                colore: "var(--club-ink)",
              },
              {
                label: "EWMA",
                valore: formatValore(rigaAttiva.acwr_ewma),
                colore: coloreEwma,
              },
            ]}
          />
        )}

        <div className="mt-2 flex flex-wrap items-center justify-center gap-6">
          <div className="flex items-center gap-2">
            <span
              className="h-[3px] w-8 rounded-full"
              style={{ backgroundColor: "var(--club)" }}
            />

            <span className="text-sm font-bold text-zinc-300">
              ACWR Media Mobile
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="h-[3px] w-8 rounded-full"
              style={{ backgroundColor: coloreEwma }}
            />

            <span className="text-sm font-bold text-zinc-300">ACWR EWMA</span>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}

function AcwrTable({
  rows,
  parametri,
  nomiGiocatori,
}: {
  rows: AcwrRow[];
  parametri: AcwrParametriModello | null;
  nomiGiocatori: Map<string, string>;
}) {
  return (
    <div className="scrollbar-gestionale overflow-x-auto rounded-2xl border border-white/10">
      <table className="w-full min-w-[1350px] border-collapse">
        <thead>
          <tr className="bg-zinc-950">
            <th className="border-b border-white/10 px-4 py-4 text-left text-xs font-black uppercase tracking-wide text-zinc-400">
              Data
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-left text-xs font-black uppercase tracking-wide text-zinc-400">
              Giocatore
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-right text-xs font-black uppercase tracking-wide text-zinc-400">
              Player Load
              <br />
              <span className="normal-case text-zinc-600">giornaliero</span>
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-right text-xs font-black uppercase tracking-wide text-zinc-400">
              Acuto
              <br />
              <span className="normal-case text-zinc-600">Media 7gg</span>
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-right text-xs font-black uppercase tracking-wide text-zinc-400">
              Cronico
              <br />
              <span className="normal-case text-zinc-600">Media 28gg</span>
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-right text-xs font-black uppercase tracking-wide text-zinc-400">
              ACWR
              <br />
              <span className="normal-case text-zinc-600">Media Mobile</span>
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-right text-xs font-black uppercase tracking-wide text-zinc-400">
              Acuto EWMA
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-right text-xs font-black uppercase tracking-wide text-zinc-400">
              Cronico EWMA
            </th>
            <th className="border-b border-white/10 px-4 py-4 text-right text-xs font-black uppercase tracking-wide text-zinc-400">
              ACWR EWMA
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={9}
                className="px-6 py-16 text-center text-sm font-semibold text-zinc-500"
              >
                Nessun dato ACWR disponibile.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-white/5 transition hover:bg-white/[0.03]"
              >
                <td className="whitespace-nowrap px-4 py-3 text-sm font-bold text-white">
                  {formatDate(row.data)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-white">
                  {row.giocatore_id
                    ? nomiGiocatori.get(row.giocatore_id) ?? "Giocatore non disponibile"
                    : "—"}
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-zinc-300">
                  {formatNumber(row.player_load_giornaliero, 0)}
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-zinc-300">
                  {formatNumber(row.acuto_media_7gg)}
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-zinc-300">
                  {formatNumber(row.cronico_media_28gg)}
                </td>
                <td
                  className="px-4 py-3 text-right text-sm font-black"
                  style={{
                    color:
                      coloreZonaAcwr(row.acwr_media_mobile, parametri) ??
                      "#ffffff",
                  }}
                >
                  {formatAcwr(row.acwr_media_mobile)}
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-zinc-300">
                  {formatNumber(row.acuto_ewma)}
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-zinc-300">
                  {formatNumber(row.cronico_ewma)}
                </td>
                <td
                  className="px-4 py-3 text-right text-sm font-black"
                  style={{
                    color: coloreZonaAcwr(row.acwr_ewma, parametri) ?? "#ffffff",
                  }}
                >
                  {formatAcwr(row.acwr_ewma)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function AcwrRiskLegend({
  parametri,
}: {
  parametri: AcwrParametriModello | null;
}) {
  if (!parametri) return null;

  return (
    <div className="mt-6 rounded-2xl border border-white/10 bg-zinc-950/70 p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="text-sm font-black uppercase tracking-wide text-white">
          Zone di rischio ACWR
        </h3>

        <p className="mt-1 text-xs text-zinc-500">
          Interpretazione del rapporto carico acuto / cronico secondo i
          parametri del modello attivo.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <div className="rounded-2xl border border-sky-500/20 bg-sky-500/10 p-3 sm:p-4">
          <p className="text-sm font-black text-sky-300">Sotto-carico</p>
          <p className="text-xs text-zinc-500">Detraining</p>
          <div className="mt-3 text-lg font-black text-white sm:mt-4 sm:text-xl">
            &lt; {formatAcwr(parametri.sotto_carico_max)}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-3 sm:p-4">
          <p className="text-sm font-black text-emerald-300">Zona ottimale</p>
          <p className="text-xs text-zinc-500">Carico controllato</p>
          <div className="mt-3 text-lg font-black text-white sm:mt-4 sm:text-xl">
            {formatAcwr(parametri.zona_ottimale_min)} –{" "}
            {formatAcwr(parametri.zona_ottimale_max)}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3 sm:p-4">
          <p className="text-sm font-black text-amber-300">Attenzione</p>
          <p className="text-xs text-zinc-500">Carico da monitorare</p>
          <div className="mt-3 text-lg font-black text-white sm:mt-4 sm:text-xl">
            {formatAcwr(parametri.attenzione_min)} –{" "}
            {formatAcwr(parametri.attenzione_max)}
          </div>
        </div>

        <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-3 sm:p-4">
          <p className="text-sm font-black text-red-300">Rischio elevato</p>
          <p className="text-xs text-zinc-500">Rischio infortunio</p>
          <div className="mt-3 text-lg font-black text-white sm:mt-4 sm:text-xl">
            &gt; {formatAcwr(parametri.rischio_elevato_min)}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-4 text-xs text-zinc-500">
        <span>
          Finestra acuta:{" "}
          <strong className="text-zinc-300">
            {parametri.finestra_acuta_giorni} giorni
          </strong>
        </span>

        <span>
          Finestra cronica:{" "}
          <strong className="text-zinc-300">
            {parametri.finestra_cronica_giorni} giorni
          </strong>
        </span>

        <span>
          λ Acuto:{" "}
          <strong className="text-zinc-300">
            {formatNumber(parametri.lambda_acuto_ewma, 4)}
          </strong>
        </span>

        <span>
          λ Cronico:{" "}
          <strong className="text-zinc-300">
            {formatNumber(parametri.lambda_cronico_ewma, 4)}
          </strong>
        </span>
      </div>
    </div>
  );
}

export default function ReportAcwrClient({
  mode,
  clubId,
  squadraId,
  giocatoreId = null,
  giocatoreIds = [],
  dataDa = "",
  dataA = "",
  tipiSeduta = [],
  coloreFlag,
  giocatori = [],
}: Props) {
  const [rows, setRows] = useState<AcwrRow[]>([]);

  /*
   * Intervallo del grafico ACWR: di default le ultime 8 settimane, oppure
   * 4 settimane, la stagione intera in vista settimanale, o il periodo
   * scelto nei filtri della pagina. Vale solo per il grafico.
   */
  const [intervallo, setIntervallo] = useState<IntervalloAcwr>("8");
  const rangeGrafico = mode === "chart" ? rangeIntervallo(intervallo, dataDa, dataA) : { da: dataDa, a: dataA };
  const dataDaEff = rangeGrafico.da;
  const dataAEff = rangeGrafico.a;
  const datiGrafico = useMemo(
    () => aggregaPerData(rows, intervallo === "stagione"),
    [rows, intervallo]
  );
  const [loading, setLoading] = useState(true);
  const [parametri, setParametri] = useState<AcwrParametriModello | null>(null);
  const nomiGiocatori = useMemo(
    () =>
      new Map(
        giocatori.map((giocatore) => {
          const nomeCompleto = `${giocatore.nome ?? ""} ${
            giocatore.cognome ?? ""
          }`.trim();

          return [
            giocatore.id,
            nomeCompleto || "Giocatore senza nome",
          ];
        }),
      ),
    [giocatori],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadParametri() {
      let query = supabase
        .from("catapult_acwr_parametri_modello")
        .select(
          `
          id,
          club_id,
          squadra_id,
          finestra_acuta_giorni,
          finestra_cronica_giorni,
          lambda_acuto_ewma,
          lambda_cronico_ewma,
          sotto_carico_max,
          zona_ottimale_min,
          zona_ottimale_max,
          attenzione_min,
          attenzione_max,
          rischio_elevato_min
        `
        )
        .eq("club_id", clubId);

      if (squadraId) {
        query = query.eq("squadra_id", squadraId);
      } else {
        query = query.is("squadra_id", null);
      }

      const { data, error } = await query.maybeSingle();

      if (cancelled) return;

      if (error) {
        console.error("Errore caricamento parametri ACWR:", error);
        setParametri(null);
        return;
      }

      if (!data) {
        setParametri(null);
        return;
      }

      setParametri({
        id: data.id,
        club_id: data.club_id,
        squadra_id: data.squadra_id,
        finestra_acuta_giorni: Number(data.finestra_acuta_giorni),
        finestra_cronica_giorni: Number(data.finestra_cronica_giorni),
        lambda_acuto_ewma: Number(data.lambda_acuto_ewma),
        lambda_cronico_ewma: Number(data.lambda_cronico_ewma),
        sotto_carico_max: Number(data.sotto_carico_max),
        zona_ottimale_min: Number(data.zona_ottimale_min),
        zona_ottimale_max: Number(data.zona_ottimale_max),
        attenzione_min: Number(data.attenzione_min),
        attenzione_max: Number(data.attenzione_max),
        rischio_elevato_min: Number(data.rischio_elevato_min),
      });
    }

    void loadParametri();

    return () => {
      cancelled = true;
    };
  }, [clubId, squadraId]);

  useEffect(() => {
    let cancelled = false;

    async function loadAcwr() {
      setLoading(true);

      const dateSeduta = await dateCatapultPerTipiSeduta({
        clubId,
        tipiSeduta,
      });

      if (cancelled) return;

      if (dateSeduta !== null && dateSeduta.length === 0) {
        setRows([]);
        setLoading(false);
        return;
      }

      let query = supabase
        .from("catapult_acwr")
        .select(
          `
          id,
          club_id,
          squadra_id,
          giocatore_id,
          data,
          player_load_giornaliero,
          acuto_media_7gg,
          cronico_media_28gg,
          acwr_media_mobile,
          acuto_ewma,
          cronico_ewma,
          acwr_ewma
        `
        )
        .eq("club_id", clubId)
        .order("data", { ascending: true });

      if (squadraId) {
        query = query.eq("squadra_id", squadraId);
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

      if (dataDaEff) {
        query = query.gte("data", dataDaEff);
      }

      if (dataAEff) {
        query = query.lte("data", dataAEff);
      }

      if (dateSeduta !== null) {
        query = query.in("data", dateSeduta);
      }

      const { data, error } = await query;

      if (cancelled) return;

      if (error) {
        console.error("Errore caricamento catapult_acwr:", error);
        setRows([]);
        setLoading(false);
        return;
      }

      setRows(
        (data ?? []).map((row) => ({
          id: row.id,
          club_id: row.club_id,
          squadra_id: row.squadra_id,
          giocatore_id: row.giocatore_id,
          data: row.data,
          player_load_giornaliero: Number(row.player_load_giornaliero),
          acuto_media_7gg:
            row.acuto_media_7gg === null ? null : Number(row.acuto_media_7gg),
          cronico_media_28gg:
            row.cronico_media_28gg === null
              ? null
              : Number(row.cronico_media_28gg),
          acwr_media_mobile:
            row.acwr_media_mobile === null
              ? null
              : Number(row.acwr_media_mobile),
          acuto_ewma: row.acuto_ewma === null ? null : Number(row.acuto_ewma),
          cronico_ewma:
            row.cronico_ewma === null ? null : Number(row.cronico_ewma),
          acwr_ewma: row.acwr_ewma === null ? null : Number(row.acwr_ewma),
        }))
      );

      setLoading(false);
    }

    void loadAcwr();

    return () => {
      cancelled = true;
    };
  }, [
    clubId,
    squadraId,
    giocatoreId,
    giocatoreIds.join(","),
    dataDaEff,
    dataAEff,
    tipiSeduta.join(","),
  ]);

  if (loading) {
    return (
      <AppCard>
        <div className="flex min-h-[360px] items-center justify-center">
          <Loader2 size={28} className="animate-spin text-zinc-500" />
        </div>
      </AppCard>
    );
  }

  if (mode === "chart") {
    const settimanale = intervallo === "stagione";
    return (
      <AppCard
        title={settimanale ? "ACWR della stagione — media settimanale" : "ACWR nel tempo — Media mobile e EWMA"}
        headerAction={
          <div role="group" aria-label="Intervallo del grafico ACWR" className="flex flex-wrap gap-1 rounded-xl border border-line p-1">
            {OPZIONI_INTERVALLO.map((o) => (
              <button
                key={o.chiave}
                type="button"
                onClick={() => setIntervallo(o.chiave)}
                aria-pressed={intervallo === o.chiave}
                className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition ${
                  intervallo === o.chiave ? "bg-club text-on-club" : "text-muted hover:bg-raised hover:text-ink"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        }
      >
        <AcwrChart
          rows={datiGrafico}
          coloreFlag={coloreFlag}
          zonaMin={parametri?.zona_ottimale_min ?? 0.8}
          zonaMax={parametri?.zona_ottimale_max ?? 1.3}
          etichettaData={settimanale ? (d) => `Sett. ${formatDate(d).slice(0, 5)}` : (d) => formatDate(d).slice(0, 5)}
        />
        <AcwrRiskLegend parametri={parametri} />
      </AppCard>
    );
  }

  return (
    <AppCard title="ACWR">
      <AcwrTable
        rows={rows}
        parametri={parametri}
        nomiGiocatori={nomiGiocatori}
      />
      <AcwrRiskLegend parametri={parametri} />
    </AppCard>
  );
}
