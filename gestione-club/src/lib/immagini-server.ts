// src/lib/immagini-server.ts
//
// Ridimensionamento lato server (Server Actions) con sharp, per gli upload
// che passano dal server, come i loghi di club e squadre.

import sharp from "sharp";

/**
 * Logo: PNG trasparente con lato lungo massimo `maxLato` (default 320 px,
 * cioe' 160 px a densita' 2x). PNG e non WebP perche' il logo finisce anche
 * nei PDF generati con jsPDF.
 */
export async function ridimensionaLogo(
  file: File,
  maxLato = 320
): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
    return file;
  }

  try {
    const input = Buffer.from(await file.arrayBuffer());
    const output = await sharp(input)
      .rotate()
      .resize({ width: maxLato, height: maxLato, fit: "inside", withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();

    const nomeBase = file.name.replace(/\.[^.]+$/, "") || "logo";
    return new File([new Uint8Array(output)], `${nomeBase}.png`, { type: "image/png" });
  } catch (error) {
    console.error("Ridimensionamento logo non riuscito, uso l'originale:", error);
    return file;
  }
}
