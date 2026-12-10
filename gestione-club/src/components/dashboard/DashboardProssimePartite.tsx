import { getAppContext } from "@/lib/app-context/server";
import {
  getUpcomingEventiClub,
  getUpcomingPartite,
} from "@/lib/services/dashboard.service";
import DashboardEventCard from "./DashboardEventCard";

async function getThemeColor() {
  const ctx = await getAppContext();
  return ctx?.club?.colore ?? "#d71920";
}

export default async function DashboardProssimePartite() {
  const [partite, eventiClub, themeColor] = await Promise.all([
    getUpcomingPartite(4),
    getUpcomingEventiClub(4),
    getThemeColor(),
  ]);

  const agenda = [...partite, ...eventiClub]
    .sort((a, b) => {
      const dateComparison = a.date.localeCompare(b.date);

      if (dateComparison !== 0) {
        return dateComparison;
      }

      return a.time.localeCompare(b.time);
    })
    .slice(0, 4);

  return (
    <DashboardEventCard
      titolo="Prossimi appuntamenti"
      eventi={agenda}
      themeColor={themeColor}
      messaggioVuoto="Nessuna partita o evento in programma."
    />
  );
}
