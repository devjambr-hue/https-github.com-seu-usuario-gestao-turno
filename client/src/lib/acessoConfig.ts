import { supabase } from "@/lib/supabase";
import {
  matrizInicial,
  normalizaPermissoes,
  perfisPermitidos,
  PERFIS_CODIGOS,
  type Papel,
  type Perfil,
  type Permissoes,
} from "@shared/permissions";

/**
 * Configuração de um e-mail liberado. É uma linha própria no banco: alterar
 * este objeto nunca altera a config global nem a de outro e-mail.
 */
export type ConfigAcessoUsuario = {
  permissoes: Permissoes;
  perfis: Perfil[];
  personalizado: boolean;
};

function perfisValidos(valor: unknown, papel: Papel): Perfil[] {
  const permitidos = perfisPermitidos(papel);
  const lista = Array.isArray(valor) ? valor : [];
  const filtrados = PERFIS_CODIGOS.filter(
    perfil => permitidos.includes(perfil) && lista.includes(perfil)
  );
  return filtrados.length > 0 ? filtrados : permitidos;
}

export async function buscarConfigAcesso(
  email: string,
  papel: Papel
): Promise<ConfigAcessoUsuario> {
  const fallback: ConfigAcessoUsuario = {
    permissoes: matrizInicial(papel),
    perfis: perfisPermitidos(papel),
    personalizado: false,
  };
  const db = supabase;
  if (!db || !email.trim()) return fallback;

  const { data, error } = await db.rpc("james_config_acesso", {
    p_email: email.trim().toLowerCase(),
  });
  if (error || !data || typeof data !== "object") return fallback;

  const bruta = data as {
    permissoes?: unknown;
    perfis?: unknown;
    personalizado?: unknown;
  };
  return {
    permissoes: normalizaPermissoes(bruta.permissoes),
    perfis: perfisValidos(bruta.perfis, papel),
    personalizado: bruta.personalizado === true,
  };
}

export async function salvarConfigAcesso(input: {
  email: string;
  permissoes: Permissoes;
  perfis: Perfil[];
  liberadoPor: string;
}): Promise<{ ok: boolean; erro?: string }> {
  const db = supabase;
  if (!db) return { ok: false, erro: "Supabase não configurado neste build." };

  const { data, error } = await db.rpc("james_salvar_config_acesso", {
    p_email: input.email.trim().toLowerCase(),
    p_permissoes: input.permissoes,
    p_perfis: input.perfis,
    p_liberado_por: input.liberadoPor,
  });
  if (error) return { ok: false, erro: error.message };
  const resposta = (data ?? {}) as { ok?: boolean; erro?: string };
  if (resposta.ok !== true) {
    return { ok: false, erro: resposta.erro ?? "Falha ao salvar o acesso." };
  }
  return { ok: true };
}
