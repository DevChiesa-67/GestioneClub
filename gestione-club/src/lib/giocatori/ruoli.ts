// src/lib/giocatori/ruoli.ts
//
// Valori fissi per ruolo e categoria dei giocatori, con la nomenclatura
// rugby. Nel database restano colonne di testo (ruolo_1, ruolo_2,
// categoria): l'app scrive solo questi valori (menu a tendina) e
// normalizza in lettura i valori liberi già presenti ("U18", "u 18",
// "Under 18", "back · -", "N° 8", "Flanker Blind side"…).

export type Reparto = "Avanti" | "Trequarti";

export type Linea =
  | "Prima linea"
  | "Seconda linea"
  | "Terza linea"
  | "Mediani"
  | "Centri"
  | "Ali"
  | "Estremo";

export type RuoloRugby =
  | "Pilone sx"
  | "Tallonatore"
  | "Pilone dx"
  | "Seconda linea"
  | "Flanker"
  | "Numero 8"
  | "Mediano di mischia"
  | "Mediano d'apertura"
  | "Primo centro"
  | "Secondo centro"
  | "Ala"
  | "Estremo";

export const RUOLI: { valore: RuoloRugby; numero: string; linea: Linea; reparto: Reparto }[] = [
  { valore: "Pilone sx", numero: "1", linea: "Prima linea", reparto: "Avanti" },
  { valore: "Tallonatore", numero: "2", linea: "Prima linea", reparto: "Avanti" },
  { valore: "Pilone dx", numero: "3", linea: "Prima linea", reparto: "Avanti" },
  { valore: "Seconda linea", numero: "4-5", linea: "Seconda linea", reparto: "Avanti" },
  { valore: "Flanker", numero: "6-7", linea: "Terza linea", reparto: "Avanti" },
  { valore: "Numero 8", numero: "8", linea: "Terza linea", reparto: "Avanti" },
  { valore: "Mediano di mischia", numero: "9", linea: "Mediani", reparto: "Trequarti" },
  { valore: "Mediano d'apertura", numero: "10", linea: "Mediani", reparto: "Trequarti" },
  { valore: "Primo centro", numero: "12", linea: "Centri", reparto: "Trequarti" },
  { valore: "Secondo centro", numero: "13", linea: "Centri", reparto: "Trequarti" },
  { valore: "Ala", numero: "11-14", linea: "Ali", reparto: "Trequarti" },
  { valore: "Estremo", numero: "15", linea: "Estremo", reparto: "Trequarti" },
];

export const LINEE_AVANTI: Linea[] = ["Prima linea", "Seconda linea", "Terza linea"];
export const LINEE_TREQUARTI: Linea[] = ["Mediani", "Centri", "Ali", "Estremo"];

const PER_VALORE = new Map(RUOLI.map((r) => [r.valore, r]));

function pulisci(testo: string) {
  return testo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[°ºª·.\-_/()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Converte un ruolo scritto liberamente nel valore fisso, se riconoscibile. */
export function normalizzaRuolo(testo: string | null | undefined): RuoloRugby | null {
  if (!testo) return null;
  const t = pulisci(testo);
  if (!t) return null;

  if (/^(1|pilone (sx|sinistro|sin|loose ?head))$/.test(t) || t === "loosehead") return "Pilone sx";
  if (/^(3|pilone (dx|destro|des|tight ?head))$/.test(t) || t === "tighthead") return "Pilone dx";
  if (/^(2|tallonatore|tallonator|hooker)$/.test(t)) return "Tallonatore";
  if (/^(4|5|(seconda|2a|2)( linea)?( (sx|dx))?|lock)$/.test(t)) return "Seconda linea";
  if (/^(6|7|flanker|flanker (blind|open)( side)?|(terza|3a|3) linea( (ala|sx|dx))?|flanchista)$/.test(t)) return "Flanker";
  if (/^(8|n 8|no 8|nr 8|numero 8|numero otto|terza centro)$/.test(t)) return "Numero 8";
  if (/^(9|mediano (di )?mischia|mediano mischia|scrum ?half|mm)$/.test(t)) return "Mediano di mischia";
  if (/^(10|mediano (d )?apertura|mediano d apertura|apertura|fly ?half|ma)$/.test(t)) return "Mediano d'apertura";
  if (/^(12|primo centro|centro 1|inside centre|inside center)$/.test(t)) return "Primo centro";
  if (/^(13|secondo centro|centro 2|outside centre|outside center)$/.test(t)) return "Secondo centro";
  if (/^(11|14|ala|ala (sx|dx|sinistra|destra)|wing)$/.test(t)) return "Ala";
  if (/^(15|estremo|full ?back)$/.test(t)) return "Estremo";
  if (t === "pilone") return "Pilone sx";
  if (t === "centro") return "Primo centro";
  return null;
}

export function infoRuolo(ruolo: RuoloRugby | null) {
  return ruolo ? PER_VALORE.get(ruolo) ?? null : null;
}

/** Reparto derivato dal ruolo (con ripiego sul vecchio campo testuale). */
export function repartoGiocatore(
  ruolo1: string | null | undefined,
  ruolo2?: string | null,
  repartoTesto?: string | null
): Reparto | null {
  const r = infoRuolo(normalizzaRuolo(ruolo1)) ?? infoRuolo(normalizzaRuolo(ruolo2));
  if (r) return r.reparto;
  const t = pulisci(repartoTesto ?? "");
  if (/avant|forward|mischia/.test(t)) return "Avanti";
  if (/trequart|back|linea arretrata/.test(t)) return "Trequarti";
  return null;
}

/* ---------------- Categorie ---------------- */

export const CATEGORIE = [
  "Under 6",
  "Under 8",
  "Under 10",
  "Under 12",
  "Under 14",
  "Under 16",
  "Under 18",
  "Under 20",
  "Seniores",
  "Old",
] as const;

export type Categoria = (typeof CATEGORIE)[number];

export function normalizzaCategoria(testo: string | null | undefined): Categoria | null {
  if (!testo) return null;
  const t = pulisci(testo).replace(/\s/g, "");
  const m = t.match(/^(?:u|under|under-?)(\d{1,2})$/);
  if (m) {
    const n = `Under ${Number(m[1])}`;
    return (CATEGORIE as readonly string[]).includes(n) ? (n as Categoria) : null;
  }
  if (/^(senior|seniores|seniors|prima squadra|cadetta)$/.test(t)) return "Seniores";
  if (/^(old|oldies|veterani)$/.test(t)) return "Old";
  return null;
}
