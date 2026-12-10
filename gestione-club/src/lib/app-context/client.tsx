// src/lib/app-context/client.tsx

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import { supabase } from "@/lib/supabase-client";
import type { AppContextData } from "./types";

type AppContextValue = AppContextData & {
  canAccess: (permissionKey: string) => boolean;
  /** Cambia squadra attiva e ricarica la pagina. */
  selezionaSquadra: (squadraId: string) => Promise<void>;
  /** Cambia club attivo (solo admin) e ricarica la pagina. */
  selezionaClub: (clubId: string) => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppContextProvider({
  value,
  children,
}: {
  value: AppContextData;
  children: ReactNode;
}) {
  const allowed = useMemo(
    () => (value.permessi ? new Set(value.permessi) : null),
    [value.permessi]
  );

  const canAccess = useCallback(
    (key: string) => value.isAdmin || allowed === null || allowed.has(key),
    [allowed, value.isAdmin]
  );

  const selezionaSquadra = useCallback(
    async (squadraId: string) => {
      if (!value.squadre.some((s) => s.id === squadraId)) return;

      const { error } = await supabase
        .from("profili")
        .update({
          last_squadra_id: squadraId,
          updated_at: new Date().toISOString(),
        })
        .eq("auth_user_id", value.userId);

      if (error) {
        console.error("Errore selezione squadra:", error);
        return;
      }

      window.location.reload();
    },
    [value.squadre, value.userId]
  );

  const selezionaClub = useCallback(
    async (clubId: string) => {
      if (!value.isAdmin) return;

      // Club e squadra formano un unico contesto: col nuovo club si
      // riparte dalla sua prima squadra.
      const { data: primaSquadra, error: squadraError } = await supabase
        .from("squadre")
        .select("id")
        .eq("club_id", clubId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (squadraError) {
        console.error(squadraError);
        return;
      }

      const { error } = await supabase
        .from("profili")
        .update({
          last_club_id: clubId,
          last_squadra_id: primaSquadra?.id ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("auth_user_id", value.userId);

      if (error) {
        console.error(error);
        return;
      }

      window.location.reload();
    },
    [value.isAdmin, value.userId]
  );

  const ctx = useMemo<AppContextValue>(
    () => ({ ...value, canAccess, selezionaSquadra, selezionaClub }),
    [value, canAccess, selezionaSquadra, selezionaClub]
  );

  return <AppContext.Provider value={ctx}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext va usato dentro AppContextProvider");
  }
  return ctx;
}

/** Variante che non lancia: utile nei componenti usati anche fuori dalla dashboard. */
export function useOptionalAppContext(): AppContextValue | null {
  return useContext(AppContext);
}
