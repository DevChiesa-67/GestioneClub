// src/lib/colore-club.ts
//
// Variabili CSS derivate dal colore del club:
//   --club            colore del club (azione principale, voce attiva…)
//   --on-club         testo sopra il colore del club (scuro se il colore è
//                     chiaro, es. giallo; bianco altrimenti)
//   --club-ink-light  colore club usabile come TESTO su sfondo chiaro: se il
//                     contrasto con il bianco è < 4.5:1 si usa il testo scuro
//   --club-ink-dark   colore club usabile come TESTO su sfondo scuro: se il
//                     contrasto è < 4.5:1 si schiarisce fino a raggiungerlo
// Il tema attivo sceglie --club-ink fra le ultime due (vedi globals.css).

export const TESTO_SCURO = "#1F2329";
export const TESTO_CHIARO = "#FFFFFF";
const CARD_CHIARA = "#FFFFFF";
const CARD_SCURA = "#15181C";

type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb | null {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: Rgb) {
  return `#${[r, g, b]
    .map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

export function luminanza(rgb: Rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrasto(a: string, b: string) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return 1;
  const la = luminanza(ra);
  const lb = luminanza(rb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mescola(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export type VariabiliClub = {
  club: string;
  onClub: string;
  clubInkLight: string;
  clubInkDark: string;
};

export function calcolaVariabiliClub(colore: string): VariabiliClub {
  const rgb = hexToRgb(colore) ?? hexToRgb("#d71920")!;
  const club = rgbToHex(rgb);

  const onClub =
    contrasto(club, TESTO_CHIARO) >= contrasto(club, TESTO_SCURO)
      ? TESTO_CHIARO
      : TESTO_SCURO;

  const clubInkLight = contrasto(club, CARD_CHIARA) >= 4.5 ? club : TESTO_SCURO;

  let clubInkDark = club;
  for (let t = 0.1; contrasto(clubInkDark, CARD_SCURA) < 5 && t <= 1; t += 0.1) {
    clubInkDark = rgbToHex(mescola(rgb, [255, 255, 255], t));
  }

  return { club, onClub, clubInkLight, clubInkDark };
}

export function stileVariabiliClub(colore: string): Record<string, string> {
  const v = calcolaVariabiliClub(colore);
  return {
    "--club": v.club,
    "--on-club": v.onClub,
    "--club-ink-light": v.clubInkLight,
    "--club-ink-dark": v.clubInkDark,
  };
}
