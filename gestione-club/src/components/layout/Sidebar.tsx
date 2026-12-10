// src/components/layout/Sidebar.tsx
//
// Sidebar in due modalità:
//  · estesa (248 px): logo, nome club e stagione, voci in gruppi con titolo;
//    voce attiva con sfondo club al 10% e testo/pallino nel colore club.
//  · compatta (76 px): sole icone con aria-label e tooltip, voce attiva
//    piena nel colore club.
// Sotto i 900 px la stessa sidebar è un pannello a scomparsa (vedi AppShell).

"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronsUpDown,
  Download,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAppContext } from "@/lib/app-context/client";
import { urlImmagine } from "@/lib/immagini";
import {
  APP_MENU_ITEMS,
  GRUPPI_MENU,
  isVoceAttiva,
  type AppMenuItem,
} from "@/lib/navigation/app-menu";
import { cn } from "@/lib/utils";

type SidebarProps = {
  compatta: boolean;
  onToggleCompatta: () => void;
  /** Modalità pannello mobile: mostra il pulsante di chiusura. */
  mobile?: boolean;
  onClose?: () => void;
  onInstallaApp?: () => void;
  mostraInstallaApp?: boolean;
};

function iniziali(testo: string) {
  return (
    testo
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "C"
  );
}

function LogoClub({ dimensione }: { dimensione: number }) {
  const { club } = useAppContext();
  const [rotto, setRotto] = useState(false);

  if (club?.logoUrl && !rotto) {
    return (
      <Image
        src={urlImmagine(club.logoUrl, dimensione * 2)}
        alt=""
        width={dimensione}
        height={dimensione}
        className="shrink-0 object-contain"
        style={{ width: dimensione, height: dimensione }}
        onError={() => setRotto(true)}
        priority
      />
    );
  }

  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-xl bg-club font-display font-bold text-on-club"
      style={{ width: dimensione, height: dimensione, fontSize: dimensione * 0.4 }}
      aria-hidden="true"
    >
      {iniziali(club?.nome ?? "Club")}
    </span>
  );
}

function VoceMenu({
  item,
  attiva,
  compatta,
}: {
  item: AppMenuItem;
  attiva: boolean;
  compatta: boolean;
}) {
  const Icon = item.icon;
  const router = useRouter();
  /*
   * Niente prefetch automatico: ogni voce visibile faceva rendere al
   * server l'intera pagina (con le sue query Supabase) a ogni apertura.
   * Si precarica solo quando l'utente mostra l'intenzione (hover/focus).
   */
  const intento = {
    prefetch: false as const,
    onMouseEnter: () => router.prefetch(item.href),
    onFocus: () => router.prefetch(item.href),
    onTouchStart: () => router.prefetch(item.href),
  };

  if (compatta) {
    return (
      <Link
        {...intento}
        href={item.href}
        aria-label={item.label}
        aria-current={attiva ? "page" : undefined}
        className={cn(
          "group relative flex h-11 w-11 items-center justify-center rounded-xl transition",
          attiva ? "bg-club text-on-club" : "text-muted hover:bg-raised hover:text-ink"
        )}
      >
        <Icon size={20} aria-hidden />
        {/* Tooltip col nome */}
        <span
          role="tooltip"
          className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm font-medium text-ink opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {item.label}
        </span>
      </Link>
    );
  }

  return (
    <Link
      {...intento}
      href={item.href}
      aria-current={attiva ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] font-medium transition",
        attiva ? "bg-club-soft font-semibold text-club-ink" : "text-muted hover:bg-raised hover:text-ink"
      )}
    >
      <Icon size={20} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {attiva && <span className="h-2 w-2 shrink-0 rounded-full bg-club" aria-hidden="true" />}
    </Link>
  );
}

export function Sidebar({
  compatta,
  onToggleCompatta,
  mobile = false,
  onClose,
  onInstallaApp,
  mostraInstallaApp = false,
}: SidebarProps) {
  const pathname = usePathname();
  const ctx = useAppContext();
  const { club, squadra, clubs, isAdmin, canAccess, profilo } = ctx;

  const [menuClubAperto, setMenuClubAperto] = useState(false);
  const [menuUtenteAperto, setMenuUtenteAperto] = useState(false);
  const menuUtenteRef = useRef<HTMLDivElement>(null);
  const menuClubRef = useRef<HTMLDivElement>(null);

  // Chiude i menu cliccando fuori o con Esc.
  useEffect(() => {
    function fuori(event: MouseEvent) {
      const t = event.target as Node;
      if (menuUtenteRef.current && !menuUtenteRef.current.contains(t)) setMenuUtenteAperto(false);
      if (menuClubRef.current && !menuClubRef.current.contains(t)) setMenuClubAperto(false);
    }
    function esc(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuUtenteAperto(false);
        setMenuClubAperto(false);
      }
    }
    document.addEventListener("mousedown", fuori);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuori);
      document.removeEventListener("keydown", esc);
    };
  }, []);

  const voci = APP_MENU_ITEMS.filter((item) => canAccess(item.permissionKey));
  const vociUtente = voci.filter((item) => item.showInUserMenu);
  const stagione = squadra?.stagione ?? club?.stagione ?? null;
  const nomeUtente =
    [profilo.nome, profilo.cognome].filter(Boolean).join(" ") || profilo.email || "Profilo";

  return (
    <nav
      aria-label="Navigazione principale"
      className={cn(
        "flex h-full flex-col border-r border-line bg-card",
        compatta ? "w-[76px] items-center" : "w-[248px]"
      )}
    >
      {/* Intestazione club */}
      <div
        ref={menuClubRef}
        className={cn("relative shrink-0 border-b border-line", compatta ? "px-2 py-4" : "px-4 py-4")}
      >
        <div className={cn("flex items-center gap-3", compatta && "justify-center")}>
          <LogoClub dimensione={compatta ? 40 : 48} />
          {!compatta && (
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xl font-semibold leading-tight text-ink">
                {club?.nome ?? "Nessun club"}
              </p>
              <p className="truncate text-sm text-muted">
                {stagione ? `Stagione ${stagione}` : "Stagione non impostata"}
              </p>
            </div>
          )}
          {mobile && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi menu"
              className="tap flex items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink"
            >
              <X size={22} aria-hidden />
            </button>
          )}
        </div>

        {isAdmin && clubs.length > 1 && !compatta && (
          <>
            <button
              type="button"
              onClick={() => setMenuClubAperto((v) => !v)}
              aria-expanded={menuClubAperto}
              className="mt-3 flex min-h-11 w-full items-center justify-between rounded-xl border border-line px-3 text-sm font-medium text-ink hover:bg-raised"
            >
              Cambia club
              <ChevronsUpDown size={16} aria-hidden className="text-muted" />
            </button>
            {menuClubAperto && (
              <ul className="absolute inset-x-4 top-full z-50 mt-1 max-h-80 overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-xl">
                {clubs.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuClubAperto(false);
                        void ctx.selezionaClub(c.id);
                      }}
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-raised"
                    >
                      <span className="min-w-0 flex-1 truncate">{c.nome}</span>
                      {c.id === club?.id && <Check size={16} className="text-club-ink" aria-label="Club attivo" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {/* Voci */}
      <div className={cn("min-h-0 flex-1 overflow-y-auto py-3 scrollbar-gestionale", compatta ? "px-2" : "px-3")}>
        {GRUPPI_MENU.map((gruppo) => {
          const vociGruppo = voci.filter((item) => item.gruppo === gruppo);
          if (vociGruppo.length === 0) return null;
          return (
            <div key={gruppo} className="mb-4">
              {compatta ? (
                <div className="mx-auto mb-2 h-px w-8 bg-line" aria-hidden="true" />
              ) : (
                <p className="mb-1 px-3 text-xs font-semibold tracking-[0.08em] text-muted">{gruppo}</p>
              )}
              <ul className={cn("space-y-1", compatta && "flex flex-col items-center")}>
                {vociGruppo.map((item) => (
                  <li key={item.href}>
                    <VoceMenu item={item} attiva={isVoceAttiva(pathname, item)} compatta={compatta} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Piede: tema, utente, compatta */}
      <div className={cn("shrink-0 space-y-1 border-t border-line py-3", compatta ? "px-2" : "px-3")}>
        <ThemeToggle compatto={compatta} />

        <div ref={menuUtenteRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuUtenteAperto((v) => !v)}
            aria-expanded={menuUtenteAperto}
            aria-label={compatta ? `Menu utente: ${nomeUtente}` : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl text-left transition hover:bg-raised",
              compatta ? "w-11 justify-center" : "w-full px-2"
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-sm font-semibold text-ink ring-1 ring-line">
              {iniziali(nomeUtente)}
            </span>
            {!compatta && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{nomeUtente}</span>
                  <span className="block truncate text-xs capitalize text-muted">
                    {profilo.tipoProfilo ?? "utente"}
                  </span>
                </span>
                <MoreHorizontal size={18} className="text-muted" aria-hidden />
              </>
            )}
          </button>

          {menuUtenteAperto && (
            <ul
              className={cn(
                "absolute bottom-full z-50 mb-2 w-60 rounded-xl border border-line bg-card p-1 shadow-xl",
                compatta ? "left-0" : "inset-x-0 w-auto"
              )}
            >
              {vociUtente.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      onClick={() => setMenuUtenteAperto(false)}
                      className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-ink hover:bg-raised"
                    >
                      <Icon size={18} aria-hidden className="text-muted" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
              {mostraInstallaApp && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuUtenteAperto(false);
                      onInstallaApp?.();
                    }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-ink hover:bg-raised"
                  >
                    <Download size={18} aria-hidden className="text-muted" />
                    Installa l&apos;app
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>

        {!mobile && (
          <button
            type="button"
            onClick={onToggleCompatta}
            aria-label={compatta ? "Espandi la sidebar" : "Riduci la sidebar"}
            title={compatta ? "Espandi la sidebar" : "Riduci la sidebar"}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium text-muted transition hover:bg-raised hover:text-ink",
              compatta ? "w-11 justify-center" : "w-full px-3"
            )}
          >
            {compatta ? <PanelLeftOpen size={20} aria-hidden /> : <PanelLeftClose size={20} aria-hidden />}
            {!compatta && <span>Riduci menu</span>}
          </button>
        )}
      </div>
    </nav>
  );
}
