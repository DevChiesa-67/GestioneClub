import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Variabili Supabase mancanti in .env.local");
}

export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);

/**
 * Utente corrente lato client letto dalla sessione locale (getSession),
 * senza chiamare auth/v1/user. La validazione forte del token avviene
 * una volta sola lato server, nel layout (getUser). Stessa forma di
 * supabase.auth.getUser() per sostituirla senza toccare il codice
 * chiamante.
 */
export async function getClientUser() {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  return { data: { user: session?.user ?? null }, error };
}
