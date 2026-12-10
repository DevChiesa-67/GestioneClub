import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/AppShell";
import { AppContextProvider } from "@/lib/app-context/client";
import { getAppContext } from "@/lib/app-context/server";

// Favicon dinamica: mostra il logo del club attivo al posto dell'icona di
// default. Usa lo stesso contesto (memoizzato) del layout: nessuna query
// in piu'.
export async function generateMetadata(): Promise<Metadata> {
  try {
    const ctx = await getAppContext();
    const logo = ctx?.club?.logoUrl;
    if (!logo) return {};
    return { icons: { icon: logo, shortcut: logo, apple: logo } };
  } catch (error) {
    console.error("Errore generazione favicon dinamica:", error);
    return {};
  }
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  /*
   * Protezione centrale di tutte le route del gruppo dashboard.
   * getAppContext() valida la sessione con getUser() una sola volta per
   * richiesta e carica profilo, club, squadre e permessi, poi condivisi
   * con tutti i componenti client tramite AppContextProvider.
   */
  const ctx = await getAppContext();

  if (!ctx) {
    redirect("/login");
  }

  return (
    <AppContextProvider value={ctx}>
      <AppShell>{children}</AppShell>
    </AppContextProvider>
  );
}
