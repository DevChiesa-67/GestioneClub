// src/lib/app-context/types.ts
//
// Contesto applicativo condiviso: sessione + profilo + club attivo +
// squadra attiva + permessi. Viene caricato UNA volta per richiesta lato
// server (vedi server.ts) e passato ai componenti client tramite
// AppContextProvider, così nessun componente deve più richiamare da solo
// auth/v1/user, "profili", "club" o "squadre".

export type AppProfilo = {
  id: string;
  authUserId: string;
  nome: string | null;
  cognome: string | null;
  email: string | null;
  tipoProfilo: string | null;
  lastClubId: string | null;
  lastSquadraId: string | null;
};

export type AppClub = {
  id: string;
  nome: string;
  slug: string | null;
  logoUrl: string | null;
  /** Colore del club: club.colore_primario, con ripiego su colore_flag. */
  colore: string;
  /** Stagione corrente se presente sul club (facoltativa). */
  stagione: string | null;
};

export type AppSquadra = {
  id: string;
  nome: string;
  categoria: string | null;
  stagione: string | null;
};

export type AppContextData = {
  userId: string;
  profilo: AppProfilo;
  /** Club accessibili dall'utente (tutti gli attivi per l'admin). */
  clubs: AppClub[];
  club: AppClub | null;
  squadre: AppSquadra[];
  squadra: AppSquadra | null;
  isAdmin: boolean;
  isGiocatore: boolean;
  /** Id del giocatore collegato al profilo, solo per tipo "giocatore". */
  giocatoreId: string | null;
  /** Chiavi pagina consentite; null = tutte (admin). */
  permessi: string[] | null;
};

export const DEFAULT_CLUB_COLOR = "#d71920";
