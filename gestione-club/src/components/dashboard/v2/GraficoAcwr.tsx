"use client";

// Linea ACWR con la fascia ottimale 0,8–1,3 evidenziata. SVG disegnato
// alla larghezza reale del contenitore: il testo non si rimpicciolisce.

import { useEffect, useRef, useState } from "react";

export type PuntoGraficoAcwr = { data: string; valore: number; etichetta?: string };

export const ACWR_MIN = 0.8;
export const ACWR_MAX = 1.3;

function formatData(iso: string) {
  return new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" }).format(
    new Date(`${iso}T12:00:00`)
  );
}

export function GraficoAcwr({
  punti,
  altezza = 220,
  titolo = "ACWR medio di squadra",
}: {
  punti: PuntoGraficoAcwr[];
  altezza?: number;
  titolo?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [larghezza, setLarghezza] = useState(640);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setLarghezza(Math.max(280, Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (punti.length < 2) {
    return <p className="py-10 text-center text-sm text-muted">Dati di carico insufficienti per il grafico ACWR.</p>;
  }

  const W = larghezza;
  const H = altezza;
  const sx = 36;
  const top = 14;
  const bottom = 28;
  const h = H - top - bottom;
  const w = W - sx - 8;
  const maxV = Math.max(1.8, ...punti.map((p) => p.valore));
  const y = (v: number) => top + h - (v / maxV) * h;
  const x = (i: number) => sx + (i / (punti.length - 1)) * w;
  const path = punti.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valore).toFixed(1)}`).join(" ");
  const ultimo = punti[punti.length - 1];
  const fuori = ultimo.valore > ACWR_MAX || ultimo.valore < ACWR_MIN;
  const passoEtichette = Math.max(1, Math.ceil(punti.length / Math.max(2, Math.floor(W / 90))));

  return (
    <figure ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={`${titolo}: ultimo valore ${ultimo.valore.toLocaleString("it-IT")}`}>
        {/* fascia ottimale */}
        <rect x={sx} y={y(ACWR_MAX)} width={w} height={y(ACWR_MIN) - y(ACWR_MAX)} fill="var(--ok)" opacity={0.12} />
        <line x1={sx} x2={sx + w} y1={y(ACWR_MAX)} y2={y(ACWR_MAX)} stroke="var(--ok)" strokeDasharray="4 4" opacity={0.7} />
        <line x1={sx} x2={sx + w} y1={y(ACWR_MIN)} y2={y(ACWR_MIN)} stroke="var(--ok)" strokeDasharray="4 4" opacity={0.7} />
        {[0, 0.8, 1.3, Math.floor(maxV * 10) / 10].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
          <text key={v} x={sx - 6} y={y(v) + 4} textAnchor="end" fontSize="13" fill="var(--muted)">
            {v.toLocaleString("it-IT")}
          </text>
        ))}
        <text x={sx + 6} y={y(ACWR_MAX) - 6} textAnchor="start" fontSize="13" fill="var(--ok)">
          fascia ottimale
        </text>
        <path d={path} fill="none" stroke="var(--club-ink)" strokeWidth={2.5} strokeLinejoin="round" />
        <circle cx={x(punti.length - 1)} cy={y(ultimo.valore)} r={5} fill="var(--club-ink)" stroke="var(--card)" strokeWidth={2} />
        {punti.map((p, i) =>
          (i % passoEtichette === 0 && punti.length - 1 - i >= passoEtichette / 2) || i === punti.length - 1 ? (
            <text key={p.data} x={x(i)} y={H - 8} textAnchor={i === punti.length - 1 ? "end" : i === 0 ? "start" : "middle"} fontSize="13" fill="var(--muted)">
              {p.etichetta ?? formatData(p.data)}
            </text>
          ) : null
        )}
      </svg>
      <figcaption className="mt-2 text-sm text-muted">
        Ultimo valore{" "}
        <strong className="tabular text-ink">{ultimo.valore.toLocaleString("it-IT")}</strong>{" "}
        {fuori ? (
          <span className="font-semibold text-warn">▲ fuori fascia</span>
        ) : (
          <span className="font-semibold text-ok">● in fascia</span>
        )}
      </figcaption>
    </figure>
  );
}
