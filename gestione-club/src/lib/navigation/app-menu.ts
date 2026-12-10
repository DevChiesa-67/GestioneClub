// src/lib/navigation/app-menu.ts
//
// Struttura di navigazione. Le permissionKey restano quelle salvate in
// permessi_pagine_tipo_profilo: NON rinominarle.

import {
  Activity,
  AreaChartIcon,
  BotIcon,
  BriefcaseMedical,
  Building2,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  Dumbbell,
  Folder,
  HeartPulse,
  LayoutDashboard,
  Megaphone,
  Settings,
  Shield,
  Trophy,
  Upload,
  Users,
  Waypoints,
} from "lucide-react";

export type AppMenuItem = {
  label: string;
  href: string;
  permissionKey: string;
  icon: typeof LayoutDashboard;
  /** Gruppo della sidebar; assente = solo nel menu utente / sotto-navigazione. */
  gruppo?: GruppoMenu;
  /** Mostrato nel menu utente in fondo alla sidebar. */
  showInUserMenu?: boolean;
  /** Altri percorsi che rendono attiva la voce (sotto-sezioni). */
  attivaAnche?: string[];
};

export type GruppoMenu = "SQUADRA" | "ANALISI" | "CLUB";

export const GRUPPI_MENU: GruppoMenu[] = ["SQUADRA", "ANALISI", "CLUB"];

export const APP_MENU_ITEMS: AppMenuItem[] = [
  // SQUADRA
  { label: "Dashboard", href: "/dashboard", permissionKey: "dashboard", icon: LayoutDashboard, gruppo: "SQUADRA" },
  { label: "Calendario", href: "/calendario", permissionKey: "calendario", icon: CalendarRange, gruppo: "SQUADRA" },
  { label: "Giocatori", href: "/giocatori", permissionKey: "giocatori", icon: Users, gruppo: "SQUADRA" },
  {
    label: "Allenamenti",
    href: "/allenamenti",
    permissionKey: "allenamenti",
    icon: Dumbbell,
    gruppo: "SQUADRA",
    attivaAnche: ["/eventi"],
  },
  { label: "Partite", href: "/partite", permissionKey: "partite", icon: Trophy, gruppo: "SQUADRA" },

  // ANALISI
  { label: "Performance", href: "/performance", permissionKey: "performance", icon: Activity, gruppo: "ANALISI" },
  {
    label: "Test e misurazioni",
    href: "/test",
    permissionKey: "test",
    icon: ClipboardList,
    gruppo: "ANALISI",
    attivaAnche: ["/misurazioni"],
  },
  { label: "Infortuni", href: "/infortuni", permissionKey: "infortuni", icon: BriefcaseMedical, gruppo: "ANALISI" },

  // CLUB
  { label: "Comunicazioni", href: "/comunicazioni", permissionKey: "comunicazioni", icon: Megaphone, gruppo: "CLUB" },
  { label: "File", href: "/file", permissionKey: "file", icon: Folder, gruppo: "CLUB" },
  { label: "Giocate", href: "/giocate", permissionKey: "giocate", icon: Waypoints, gruppo: "CLUB" },

  // Sotto-sezioni (raggiunte dalle schede in testa alla pagina)
  { label: "Programmazione", href: "/allenamenti/programmazione", permissionKey: "programmazione", icon: CalendarDays },
  { label: "Misurazioni", href: "/misurazioni", permissionKey: "misurazioni", icon: HeartPulse },
  { label: "Importa dati", href: "/performance/importa-dati", permissionKey: "performance_importa_dati", icon: Upload },

  // Menu utente
  { label: "Assistente AI", href: "/ai-chat", permissionKey: "ai_chat", icon: BotIcon, showInUserMenu: true },
  { label: "Reportistica", href: "/reportistica", permissionKey: "reportistica", icon: AreaChartIcon, showInUserMenu: true },
  { label: "Utenti e permessi", href: "/utenti-permessi", permissionKey: "utenti_permessi", icon: Shield, showInUserMenu: true },
  { label: "Club", href: "/club", permissionKey: "club", icon: Building2, showInUserMenu: true },
  { label: "Impostazioni", href: "/impostazioni", permissionKey: "impostazioni", icon: Settings, showInUserMenu: true },
];

/** Schede di sotto-navigazione mostrate nell'intestazione di alcune sezioni. */
export const SOTTOSEZIONI: { radici: string[]; voci: { label: string; href: string; permissionKey: string }[] }[] = [
  {
    radici: ["/allenamenti"],
    voci: [
      { label: "Sedute", href: "/allenamenti", permissionKey: "allenamenti" },
      { label: "Programmazione", href: "/allenamenti/programmazione", permissionKey: "programmazione" },
      { label: "Esercizi", href: "/allenamenti/esercizi", permissionKey: "allenamenti" },
    ],
  },
  {
    radici: ["/test", "/misurazioni"],
    voci: [
      { label: "Test", href: "/test", permissionKey: "test" },
      { label: "Misurazioni e RPE", href: "/misurazioni", permissionKey: "misurazioni" },
    ],
  },
  {
    radici: ["/performance"],
    voci: [
      { label: "Report", href: "/performance", permissionKey: "performance" },
      { label: "Importa dati", href: "/performance/importa-dati", permissionKey: "performance_importa_dati" },
    ],
  },
];

function corrisponde(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isMenuItemActive(pathname: string, href: string): boolean {
  return corrisponde(pathname, href);
}

export function isVoceAttiva(pathname: string, item: AppMenuItem): boolean {
  return (
    corrisponde(pathname, item.href) ||
    (item.attivaAnche ?? []).some((altro) => corrisponde(pathname, altro))
  );
}

/** Voce di sotto-navigazione attiva: la più specifica che corrisponde. */
export function sottoVoceAttiva(pathname: string, hrefs: string[]) {
  return hrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}

const TITOLI: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/calendario": "Calendario",
  "/giocatori": "Giocatori",
  "/giocatori/nuovo": "Nuovo giocatore",
  "/allenamenti": "Allenamenti",
  "/allenamenti/programmazione": "Programmazione",
  "/allenamenti/esercizi": "Esercizi",
  "/allenamenti/esercizi/nuovo": "Nuovo esercizio",
  "/partite": "Partite",
  "/performance": "Performance",
  "/performance/importa-dati": "Importa dati Catapult",
  "/performance/nuovo": "Nuovo report",
  "/test": "Test e misurazioni",
  "/misurazioni": "Test e misurazioni",
  "/infortuni": "Infortuni",
  "/comunicazioni": "Comunicazioni",
  "/file": "File",
  "/giocate": "Giocate",
  "/ai-chat": "Assistente AI",
  "/reportistica": "Reportistica",
  "/reportistica/nuovo": "Nuovo report",
  "/utenti-permessi": "Utenti e permessi",
  "/club": "Club",
  "/impostazioni": "Impostazioni",
  "/eventi": "Evento",
};

const TITOLI_DETTAGLIO: [RegExp, string][] = [
  [/^\/giocatori\/[^/]+\/modifica$/, "Modifica giocatore"],
  [/^\/giocatori\/[^/]+$/, "Scheda giocatore"],
  [/^\/allenamenti\/[^/]+\/modifica$/, "Modifica seduta"],
  [/^\/partite\/[^/]+$/, "Matchday"],
  [/^\/infortuni\/[^/]+$/, "Infortunio"],
  [/^\/comunicazioni\/[^/]+$/, "Comunicazione"],
  [/^\/eventi\/[^/]+$/, "Evento"],
];

export function titoloPagina(pathname: string): string {
  if (TITOLI[pathname]) return TITOLI[pathname];
  for (const [re, titolo] of TITOLI_DETTAGLIO) if (re.test(pathname)) return titolo;
  const radice = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  return TITOLI[radice] ?? "MyClub";
}
