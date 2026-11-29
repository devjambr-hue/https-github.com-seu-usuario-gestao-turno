import { createClient } from "@supabase/supabase-js";
import { DOMINIO_PADRAO } from "@shared/permissions";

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
export const OWNER_EMAIL_PADRAO = "owner@gestao-turno.local";

/**
 * O dono dos dados é um identificador local, não uma conta corporativa.
 * Identidades antigas fora do domínio atual são descartadas na leitura para
 * que nenhuma delas continue sendo usada como chave de `user_state`.
 */
export function getOwnerEmail(): string {
  try {
    const salvo = localStorage.getItem(OWNER_EMAIL_KEY);
    if (salvo && salvo.trim().toLowerCase().endsWith(`@${DOMINIO_PADRAO}`)) {
      return salvo.trim().toLowerCase();
    }
    if (salvo) localStorage.setItem(OWNER_EMAIL_KEY, OWNER_EMAIL_PADRAO);
    return OWNER_EMAIL_PADRAO;
  } catch {
    return OWNER_EMAIL_PADRAO;
  }
}
