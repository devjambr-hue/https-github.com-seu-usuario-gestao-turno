import { supabase } from "@/lib/supabase";

/**
 * O e-mail root fica no banco, não no código: assim ele não aparece no bundle
 * público nem no repositório. Sem banco não há root — a configuração local
 * começa com `rootEmails` vazio. Não há cache em localStorage: o cliente não
 * pode inventar um root temporário enquanto a RPC não responde.
 */
export async function buscarRootEmail(): Promise<string | null> {
  const db = supabase;
  if (!db) return null;
  const { data, error } = await db.rpc("james_root_email");
  if (error || typeof data !== "string") return null;
  const email = data.trim().toLowerCase();
  return email.includes("@") ? email : null;
}
