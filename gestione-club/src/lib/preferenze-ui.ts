// src/lib/preferenze-ui.ts
//
// Preferenze di interfaccia salvate nel browser: tema (chiaro/scuro) e
// sidebar (estesa/compatta). Lo script inline in app/layout.tsx le
// applica a <html> prima del primo paint; questi helper le aggiornano.

"use client";

import { useCallback, useSyncExternalStore } from "react";

export type Tema = "light" | "dark";
export type ModoSidebar = "estesa" | "compatta";

const CHIAVE_TEMA = "myclub-tema";
const CHIAVE_SIDEBAR = "myclub-sidebar";
const EVENTO = "myclub-preferenze";

function leggiAttributo(nome: string) {
  if (typeof document === "undefined") return null;
  return document.documentElement.getAttribute(nome);
}

function iscriviti(callback: () => void) {
  window.addEventListener(EVENTO, callback);
  return () => window.removeEventListener(EVENTO, callback);
}

function salva(chiave: string, valore: string) {
  try {
    localStorage.setItem(chiave, valore);
  } catch {
    // Storage non disponibile (es. navigazione privata): vale per la sessione.
  }
}

export function useTema(): [Tema, (tema: Tema) => void] {
  const tema = useSyncExternalStore(
    iscriviti,
    () => (leggiAttributo("data-theme") === "dark" ? "dark" : "light") as Tema,
    () => "light" as Tema
  );

  const imposta = useCallback((nuovo: Tema) => {
    document.documentElement.setAttribute("data-theme", nuovo);
    salva(CHIAVE_TEMA, nuovo);
    window.dispatchEvent(new Event(EVENTO));
  }, []);

  return [tema, imposta];
}

export function useModoSidebar(): [ModoSidebar, (modo: ModoSidebar) => void] {
  const modo = useSyncExternalStore(
    iscriviti,
    () =>
      (leggiAttributo("data-sidebar") === "compatta" ? "compatta" : "estesa") as ModoSidebar,
    () => "estesa" as ModoSidebar
  );

  const imposta = useCallback((nuovo: ModoSidebar) => {
    if (nuovo === "compatta") {
      document.documentElement.setAttribute("data-sidebar", "compatta");
    } else {
      document.documentElement.removeAttribute("data-sidebar");
    }
    salva(CHIAVE_SIDEBAR, nuovo);
    window.dispatchEvent(new Event(EVENTO));
  }, []);

  return [modo, imposta];
}
