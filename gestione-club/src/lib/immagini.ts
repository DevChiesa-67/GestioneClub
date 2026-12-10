// src/lib/immagini.ts
//
// Immagini leggere: le foto dei giocatori arrivavano fino a 3072×4096 per
// riquadri di ~400 px e il logo del club a 1000×1000 per 160 px.
//
// 1. ridimensionaImmagine(): ridimensiona nel browser PRIMA dell'upload
//    (WebP, lato lungo massimo configurabile). Le nuove foto pesano
//    qualche decina di KB invece di alcuni MB.
// 2. urlImmagine(): per le URL pubbliche di Supabase Storage restituisce la
//    versione trasformata (/render/image/…?width=…) quando le
//    trasformazioni sono attive (piano Pro: NEXT_PUBLIC_SUPABASE_IMAGE_TRANSFORM=true).
//    Altrimenti restituisce l'URL originale, invariato.

const TRASFORMAZIONI_ATTIVE =
  process.env.NEXT_PUBLIC_SUPABASE_IMAGE_TRANSFORM === "true";

const MARCATORE_OGGETTO_PUBBLICO = "/storage/v1/object/public/";

export function urlImmagine(url: string, larghezza: number): string;
export function urlImmagine(
  url: string | null | undefined,
  larghezza: number
): string | null;
export function urlImmagine(
  url: string | null | undefined,
  larghezza: number
): string | null {
  if (!url) return null;
  if (!TRASFORMAZIONI_ATTIVE || !url.includes(MARCATORE_OGGETTO_PUBBLICO)) {
    return url;
  }

  const trasformata = url.replace(
    MARCATORE_OGGETTO_PUBBLICO,
    "/storage/v1/render/image/public/"
  );
  const sep = trasformata.includes("?") ? "&" : "?";
  // Supabase sceglie WebP in automatico se il browser lo supporta.
  return `${trasformata}${sep}width=${Math.round(larghezza)}&quality=75&resize=contain`;
}

type OpzioniRidimensiona = {
  /** Lato lungo massimo in pixel. */
  maxLato?: number;
  /** "image/webp" (predefinito) o "image/png" (per loghi da usare nei PDF). */
  formato?: "image/webp" | "image/png" | "image/jpeg";
  qualita?: number;
};

/**
 * Ridimensiona un'immagine nel browser. Se il file non e' un'immagine
 * decodificabile (o e' gia' piccolo e nello stesso formato) restituisce il
 * file originale.
 */
export async function ridimensionaImmagine(
  file: File,
  { maxLato = 800, formato = "image/webp", qualita = 0.82 }: OpzioniRidimensiona = {}
): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return file;
  }
  if (file.type === "image/svg+xml" || file.type === "image/gif") return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  const scala = Math.min(1, maxLato / Math.max(bitmap.width, bitmap.height));
  if (scala === 1 && file.type === formato && file.size < 300_000) {
    bitmap.close();
    return file;
  }

  const larghezza = Math.max(1, Math.round(bitmap.width * scala));
  const altezza = Math.max(1, Math.round(bitmap.height * scala));

  const canvas = document.createElement("canvas");
  canvas.width = larghezza;
  canvas.height = altezza;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, larghezza, altezza);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, formato, qualita)
  );
  if (!blob) return file;

  const estensione =
    formato === "image/webp" ? "webp" : formato === "image/png" ? "png" : "jpg";
  const nomeBase = file.name.replace(/\.[^.]+$/, "") || "immagine";

  return new File([blob], `${nomeBase}.${estensione}`, { type: formato });
}
