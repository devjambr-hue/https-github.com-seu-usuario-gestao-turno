import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Sem SSO, o app não mantém sessão do Supabase: a identidade é declarada no cliente.
// `persistSession: false` evita guardar uma sessão que nunca chega a existir.
export const supabase =
  url && anonKey
    ? createClient(url, anonKey, { auth: { persistSession: false } })
    : null;

export const isSupabaseEnabled = Boolean(supabase);

export const OWNER_EMAIL_KEY = "smart-inventory-owner-email";

export function getOwnerEmail(): string {
  try {
    return localStorage.getItem(OWNER_EMAIL_KEY) || "jamerson.silva@shopee.com";
  } catch {
    return "jamerson.silva@shopee.com";
  }
}