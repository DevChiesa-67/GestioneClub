// src/hooks/use-comunicazioni-bell.ts

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase-client";
import { useOptionalAppContext } from "@/lib/app-context/client";
import {
  comunicazioneVisibilePerProfilo,
  getComunicazioneScope,
  type ComunicazioneScope,
} from "@/lib/comunicazioni/destinatari";

export type ComunicazioneBell = {
  id: string;
  titolo: string;
  descrizione: string;
  created_at: string;
  created_by: string | null;
  destinatari_tipo: string[] | null;
  destinatari_profili: string[] | null;
  destinatari_giocatori: string[] | null;
};

/*
 * Alimenta la campanella della Topbar direttamente con le comunicazioni
 * (invece di una tabella "notifiche" separata): il conteggio e la lista
 * riflettono esattamente lo stato "letta/non letta" già usato nella
 * pagina Comunicazioni (tabella comunicazioni_letture), applicando lo
 * stesso filtro destinatari (comunicazioneVisibilePerProfilo).
 *
 * Si aggiorna in tempo reale quando arriva una nuova comunicazione nel
 * club, o quando l'utente segna qualcosa come letto da qualsiasi punto
 * del gestionale (pagina Comunicazioni o dropdown della campanella).
 */
export function useComunicazioniBell(
  onNuovaComunicazioneVisibile?: (
    comunicazione: ComunicazioneBell,
    scope: ComunicazioneScope
  ) => void
) {
  /*
   * Utente, profilo, club e giocatore collegato arrivano dal contesto
   * applicativo (caricato una volta nel layout): niente getUser/profili qui.
   */
  const appCtx = useOptionalAppContext();
  const userId = appCtx?.userId ?? null;
  const profiloId = appCtx?.profilo.id ?? null;
  const tipoProfilo = appCtx?.profilo.tipoProfilo ?? null;
  const giocatoreId = appCtx?.giocatoreId ?? null;
  const clubId = appCtx?.club?.id ?? null;

  const [comunicazioni, setComunicazioni] = useState<ComunicazioneBell[]>([]);
  const [lettureIds, setLettureIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  /*
   * Ref sempre aggiornato: evita di dover ricreare la subscription
   * realtime ogni volta che il chiamante passa una nuova funzione
   * (es. una closure ridefinita ad ogni render di Topbar).
   */
  const onNuovaComunicazioneRef = useRef(onNuovaComunicazioneVisibile);

  useEffect(() => {
    onNuovaComunicazioneRef.current = onNuovaComunicazioneVisibile;
  }, [onNuovaComunicazioneVisibile]);

  /*
   * Ref sempre aggiornati con profilo/tipo correnti, così il
   * listener realtime (che si crea solo quando cambia clubId) non
   * lavora mai con valori vecchi.
   */
  const profiloRef = useRef<{
    id: string | null;
    tipoProfilo: string | null;
    giocatoreId: string | null;
  }>({ id: null, tipoProfilo: null, giocatoreId: null });

  useEffect(() => {
    profiloRef.current = { id: profiloId, tipoProfilo, giocatoreId };
  }, [profiloId, tipoProfilo, giocatoreId]);

  const loadComunicazioni = useCallback(async (attivoClubId: string) => {
    const { data, error } = await supabase
      .from("comunicazioni")
      .select(
        "id,titolo,descrizione,created_at,created_by,destinatari_tipo,destinatari_profili,destinatari_giocatori"
      )
      .eq("club_id", attivoClubId)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      console.error("Errore caricamento comunicazioni (campanella):", error);
      return;
    }

    setComunicazioni((data ?? []) as ComunicazioneBell[]);
  }, []);

  const loadLetture = useCallback(async (attivoUserId: string) => {
    const { data, error } = await supabase
      .from("comunicazioni_letture")
      .select("comunicazione_id")
      .eq("user_id", attivoUserId);

    if (error) {
      console.error("Errore caricamento letture (campanella):", error);
      return;
    }

    setLettureIds(
      new Set((data ?? []).map((riga) => riga.comunicazione_id))
    );
  }, []);

  useEffect(() => {
    let mounted = true;

    async function init() {
      if (!userId || !clubId) {
        setLoading(false);
        return;
      }

      setLoading(true);

      await Promise.all([loadComunicazioni(clubId), loadLetture(userId)]);

      if (mounted) setLoading(false);
    }

    void init();

    return () => {
      mounted = false;
    };
  }, [loadComunicazioni, loadLetture, userId, clubId]);

  /*
   * Realtime: nuove comunicazioni nel club attivo.
   */
  useEffect(() => {
    if (!clubId) return;

    const channel = supabase
      .channel(`comunicazioni-bell-${clubId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "comunicazioni",
          filter: `club_id=eq.${clubId}`,
        },
        (payload) => {
          const nuova = payload.new as ComunicazioneBell;

          setComunicazioni((prev) => {
            if (prev.some((c) => c.id === nuova.id)) {
              return prev;
            }

            return [nuova, ...prev].slice(0, 30);
          });

          const profiloCorrente = profiloRef.current;

          if (!profiloCorrente.id) return;

          // Non notificare a chi ha appena creato la comunicazione.
          if (nuova.created_by === profiloCorrente.id) return;

          const visibile = comunicazioneVisibilePerProfilo(nuova, {
            id: profiloCorrente.id,
            tipoProfilo: profiloCorrente.tipoProfilo,
            giocatoreId: profiloCorrente.giocatoreId,
          });

          if (visibile) {
            const scope = getComunicazioneScope(
              nuova,
              profiloCorrente.id,
              profiloCorrente.giocatoreId
            );
            onNuovaComunicazioneRef.current?.(nuova, scope);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [clubId]);

  /*
   * Realtime: nuove letture proprie, segnate da qualsiasi pagina.
   */
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`comunicazioni-letture-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "comunicazioni_letture",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const nuovaLettura = payload.new as {
            comunicazione_id: string;
          };

          setLettureIds((prev) => {
            if (prev.has(nuovaLettura.comunicazione_id)) return prev;

            const next = new Set(prev);
            next.add(nuovaLettura.comunicazione_id);
            return next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const comunicazioniVisibili = useMemo(() => {
    if (!profiloId) return [];

    return comunicazioni.filter((comunicazione) =>
      comunicazioneVisibilePerProfilo(comunicazione, {
        id: profiloId,
        tipoProfilo,
        giocatoreId,
      })
    );
  }, [comunicazioni, profiloId, tipoProfilo, giocatoreId]);

  const nonLette = useMemo(
    () =>
      comunicazioniVisibili.filter((c) => !lettureIds.has(c.id)).length,
    [comunicazioniVisibili, lettureIds]
  );

  async function segnaComeLetta(comunicazioneId: string) {
    if (!userId || lettureIds.has(comunicazioneId)) return;

    setLettureIds((prev) => {
      const next = new Set(prev);
      next.add(comunicazioneId);
      return next;
    });

    const { error } = await supabase.from("comunicazioni_letture").upsert(
      {
        comunicazione_id: comunicazioneId,
        user_id: userId,
      },
      {
        onConflict: "comunicazione_id,user_id",
        ignoreDuplicates: true,
      }
    );

    if (error) {
      console.error("Errore aggiornamento lettura comunicazione:", error);
    }
  }

  async function segnaTutteComeLette() {
    const daSegnare = comunicazioniVisibili.filter(
      (c) => !lettureIds.has(c.id)
    );

    if (daSegnare.length === 0) return;

    setLettureIds((prev) => {
      const next = new Set(prev);
      daSegnare.forEach((c) => next.add(c.id));
      return next;
    });

    if (!userId) return;

    const { error } = await supabase.from("comunicazioni_letture").upsert(
      daSegnare.map((c) => ({
        comunicazione_id: c.id,
        user_id: userId,
      })),
      {
        onConflict: "comunicazione_id,user_id",
        ignoreDuplicates: true,
      }
    );

    if (error) {
      console.error("Errore aggiornamento letture comunicazioni:", error);
    }
  }

  return {
    loading,
    comunicazioni: comunicazioniVisibili,
    lettureIds,
    nonLette,
    segnaComeLetta,
    segnaTutteComeLette,
  };
}
