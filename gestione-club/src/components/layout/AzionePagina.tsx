// Permette a una pagina di mettere la propria azione principale (pulsante
// nel colore club) nell'intestazione del contenuto, a destra.
//
//   <AzionePagina><ButtonLink variant="primary" href="…">Nuovo</ButtonLink></AzionePagina>

"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const ID_SLOT_AZIONE = "azione-pagina";

function iscriviti() {
  return () => {};
}

export function AzionePagina({ children }: { children: ReactNode }) {
  const slot = useSyncExternalStore(
    iscriviti,
    () => document.getElementById(ID_SLOT_AZIONE),
    () => null
  );

  return slot ? createPortal(children, slot) : null;
}
