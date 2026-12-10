// Intestazione del contenuto: titolo pagina, squadra + data, selettore
// squadra/stagione, notifiche e azione principale a destra. Sostituisce la
// vecchia Topbar: non c'è più un header separato in alto.

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

import { useAppContext } from "@/lib/app-context/client";
import {
  SOTTOSEZIONI,
  sottoVoceAttiva,
  titoloPagina,
} from "@/lib/navigation/app-menu";
import { cn } from "@/lib/utils";

import { ID_SLOT_AZIONE } from "./AzionePagina";
import { Notifiche } from "./Notifiche";

function dataOggi() {
  const testo = new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

function SelettoreSquadra() {
  const { squadre, squadra, selezionaSquadra } = useAppContext();

  if (squadre.length === 0) return null;

  return (
    <label className="relative block">
      <span className="sr-only">Squadra e stagione</span>
      <select
        value={squadra?.id ?? ""}
        onChange={(e) => void selezionaSquadra(e.target.value)}
        className="min-h-11 w-full appearance-none rounded-xl border border-line bg-card py-2 pl-3 pr-9 text-sm font-medium text-ink outline-none transition hover:bg-raised focus:border-club sm:w-auto sm:max-w-64"
      >
        {squadre.map((s) => (
          <option key={s.id} value={s.id}>
            {[s.nome, s.stagione].filter(Boolean).join(" · ")}
          </option>
        ))}
      </select>
      <span
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        aria-hidden="true"
      >
        ▾
      </span>
    </label>
  );
}

export function ContentHeader({ onApriMenu }: { onApriMenu: () => void }) {
  const pathname = usePathname();
  const { squadra } = useAppContext();
  const titolo = titoloPagina(pathname);
  const { canAccess } = useAppContext();

  const sezione = SOTTOSEZIONI.find((s) =>
    s.radici.some((r) => pathname === r || pathname.startsWith(`${r}/`))
  );
  const vociSezione = sezione?.voci.filter((v) => canAccess(v.permissionKey)) ?? [];
  const attiva = sottoVoceAttiva(pathname, vociSezione.map((v) => v.href));

  return (
    <header className="mb-5 sm:mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onApriMenu}
          aria-label="Apri menu"
          className="tap flex items-center justify-center rounded-xl border border-line bg-card text-ink nav:hidden"
        >
          <Menu size={22} aria-hidden />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">
            {titolo}
          </h1>
          <p className="truncate text-sm text-muted">
            {squadra ? `${squadra.nome} · ` : ""}
            {dataOggi()}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
          <div className="min-w-0 flex-1 sm:flex-none">
            <SelettoreSquadra />
          </div>
          <Notifiche />
          <div id={ID_SLOT_AZIONE} className="contents" />
        </div>
      </div>

      {vociSezione.length > 1 && (
        <nav aria-label={`Sezioni di ${titolo}`} className="mt-4 overflow-x-auto scrollbar-gestionale">
          <ul className="flex min-w-max gap-1 border-b border-line">
            {vociSezione.map((v) => {
              const corrente = v.href === attiva;
              return (
                <li key={v.href}>
                  <Link
                    href={v.href}
                    aria-current={corrente ? "page" : undefined}
                    className={cn(
                      "-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold transition",
                      corrente
                        ? "border-club text-club-ink"
                        : "border-transparent text-muted hover:text-ink"
                    )}
                  >
                    {v.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
