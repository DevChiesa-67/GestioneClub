import { getAppContext } from "@/lib/app-context/server";
import { getUpcomingAllenamenti } from "@/lib/services/dashboard.service";
import DashboardEventCard from "./DashboardEventCard";

async function getThemeColor() {
  const ctx = await getAppContext();
  return ctx?.club?.colore ?? "#d71920";
}

export default async function DashboardProssimiAllenamenti() {
  const [eventi, themeColor] = await Promise.all([
    getUpcomingAllenamenti(4),
    getThemeColor(),
  ]);

  return (
    <DashboardEventCard
      titolo="Prossimi allenamenti"
      eventi={eventi}
      themeColor={themeColor}
      messaggioVuoto="Nessun allenamento in programma."
    />
  );
}
