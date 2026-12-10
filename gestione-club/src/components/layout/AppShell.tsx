"use client";

import { ReactNode, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";

import { ContentHeader } from "./ContentHeader";
import { Sidebar } from "./Sidebar";
import { PushSubscriptionManager } from "@/components/notifiche/PushSubscriptionManager";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { useAppContext } from "@/lib/app-context/client";
import {
  appartieneAllaSezione,
  pulisciFiltriAllenamenti,
} from "@/lib/allenamenti/filtri-sezione";
import { useModoSidebar } from "@/lib/preferenze-ui";
import { cn } from "@/lib/utils";

// Chatbot (solo admin) caricato a parte: non pesa sul bundle degli altri.
const ClaudeChatbot = dynamic(() => import("@/components/ai/ClaudeChatbot"));

/*
 * "beforeinstallprompt" non è nei tipi DOM standard: tipizzato a mano con
 * la sola forma che serve (prompt nativo + esito).
 */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function useInstallaApp() {
  const { showToast } = useToast();
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installata, setInstallata] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  });

  useEffect(() => {
    function onPrompt(e: Event) {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    }
    function onInstallata() {
      setPrompt(null);
      setInstallata(true);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstallata);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstallata);
    };
  }, []);

  async function installa() {
    if (!prompt) {
      const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
      showToast({
        type: "info",
        title: "Installa l'app",
        message: ios
          ? 'Da Safari tocca "Condividi" e scegli "Aggiungi a Home".'
          : 'Apri il menu del browser (⋮) e scegli "Installa app".',
        durationMs: 8000,
      });
      return;
    }
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  }

  return { installa, mostra: !installata };
}

function Shell({ children }: { children: ReactNode }) {
  const { isAdmin, club } = useAppContext();
  const pathname = usePathname();
  const [modo, setModo] = useModoSidebar();
  const compatta = modo === "compatta";
  const [drawerAperto, setDrawerAperto] = useState(false);
  const { installa, mostra } = useInstallaApp();

  /*
   * I filtri della pagina Allenamenti sopravvivono agli spostamenti
   * dentro la sezione e si azzerano appena si esce: la pulizia sta qui
   * perché AppShell è montato su ogni pagina della dashboard.
   */
  useEffect(() => {
    if (!appartieneAllaSezione(pathname)) pulisciFiltriAllenamenti();
  }, [pathname]);

  // Il pannello mobile si chiude cambiando pagina.
  const [ultimoPath, setUltimoPath] = useState(pathname);
  if (ultimoPath !== pathname) {
    setUltimoPath(pathname);
    setDrawerAperto(false);
  }

  // Pannello aperto: blocca lo scroll e chiude con Esc.
  useEffect(() => {
    if (!drawerAperto) return;
    const prima = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerAperto(false);
    }
    document.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prima;
      document.removeEventListener("keydown", esc);
    };
  }, [drawerAperto]);

  return (
    <div className="min-h-dvh bg-app text-ink">
      <a
        href="#contenuto"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2"
      >
        Vai al contenuto
      </a>

      <PushSubscriptionManager />

      {/* Sidebar desktop (≥ 900 px): colonna fissa, non copre il contenuto. */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden nav:block",
          compatta ? "w-[76px]" : "w-[248px]"
        )}
      >
        <Sidebar
          compatta={compatta}
          onToggleCompatta={() => setModo(compatta ? "estesa" : "compatta")}
          onInstallaApp={() => void installa()}
          mostraInstallaApp={mostra}
        />
      </div>

      {/* Pannello a scomparsa (< 900 px) */}
      <div
        className={cn(
          "fixed inset-0 z-50 nav:hidden",
          drawerAperto ? "pointer-events-auto" : "pointer-events-none"
        )}
        aria-hidden={!drawerAperto}
      >
        <div
          className={cn(
            "absolute inset-0 bg-scrim transition-opacity",
            drawerAperto ? "opacity-100" : "opacity-0"
          )}
          onClick={() => setDrawerAperto(false)}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={cn(
            "absolute inset-y-0 left-0 max-w-[85vw] shadow-2xl transition-transform duration-200",
            drawerAperto ? "translate-x-0" : "-translate-x-full"
          )}
        >
          {drawerAperto && (
            <Sidebar
              compatta={false}
              mobile
              onClose={() => setDrawerAperto(false)}
              onToggleCompatta={() => {}}
              onInstallaApp={() => void installa()}
              mostraInstallaApp={mostra}
            />
          )}
        </div>
      </div>

      <div
        className={cn(
          "min-w-0 transition-[padding] duration-200",
          compatta ? "nav:pl-[76px]" : "nav:pl-[248px]"
        )}
      >
        <main
          id="contenuto"
          className="mx-auto w-full min-w-0 max-w-[1200px] px-4 pb-24 pt-4 sm:px-6 sm:pt-6 nav:pb-10"
        >
          <ContentHeader onApriMenu={() => setDrawerAperto(true)} />
          {children}
        </main>

        {isAdmin && <ClaudeChatbot coloreFlag={club?.colore ?? "#d71920"} />}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <Shell>{children}</Shell>
    </ToastProvider>
  );
}
