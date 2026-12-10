// Presenze per settimana: barre neutre, l'ultima nel colore del club.
// Barre in HTML/CSS (non SVG scalato): il testo resta a dimensione reale
// a qualsiasi larghezza, anche su telefono.

import type { SettimanaPresenze } from "@/lib/services/dashboard-panoramica";
import { cn } from "@/lib/utils";

export function GraficoPresenze({ settimane }: { settimane: SettimanaPresenze[] }) {
  if (settimane.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted">
        Nessuna presenza registrata nelle ultime 8 settimane.
      </p>
    );
  }

  return (
    <figure className="@container">
      <div
        className="relative flex h-56 items-end gap-1.5 border-b border-line @md:gap-3"
        role="img"
        aria-label={`Presenze per settimana. Ultima settimana ${settimane[settimane.length - 1].percentuale}%`}
      >
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line" aria-hidden />
        {settimane.map((s, i) => {
          const ultima = i === settimane.length - 1;
          return (
            <div key={s.inizio} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" aria-hidden>
              <span
                className={cn(
                  "tabular mb-1 text-xs @md:text-sm",
                  ultima ? "font-bold text-club-ink" : "hidden font-medium text-muted @[26rem]:block"
                )}
              >
                {s.percentuale}%
              </span>
              <div
                className={cn("w-full max-w-14 rounded-t-md", ultima ? "bg-club" : "bg-line-strong")}
                style={{ height: `${Math.max(2, s.percentuale) * 0.8}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5 @md:gap-3" aria-hidden>
        {settimane.map((s, i) => (
          <span
            key={s.inizio}
            className={cn(
              "min-w-0 flex-1 truncate text-center text-xs text-muted",
              // Su schermi stretti mostra un'etichetta sì e una no.
              i % 2 === 1 && i !== settimane.length - 1 ? "invisible @[30rem]:visible" : ""
            )}
          >
            {s.etichetta}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Presenze per settimana</caption>
        <tbody>
          {settimane.map((s) => (
            <tr key={s.inizio}>
              <th scope="row">Settimana del {s.etichetta}</th>
              <td>
                {s.percentuale}% ({s.presenti} su {s.totale})
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
