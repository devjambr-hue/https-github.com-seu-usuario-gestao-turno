/**
 * API HTTP do JAMES.
 *
 * Uma chamada autenticada só pela chave, sem e-mail e sem login:
 *
 *   GET https://<projeto>.supabase.co/functions/v1/james-api
 *   x-api-key: jam_…
 *
 * Recursos: `?recurso=tudo` (padrão), `colaboradores`, `funcoes`, `nomes`,
 * `plano`, `execucao`.
 *
 * A validação e a leitura moram no Postgres (`public.james_dados`), que
 * guarda apenas o hash da chave. Esta função é só a porta HTTP: cabeçalhos
 * CORS, `x-api-key` e tradução do resultado para status 200/401.
 */

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "x-api-key, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const RECURSOS = new Set([
  "tudo",
  "colaboradores",
  "funcoes",
  "nomes",
  "plano",
  "execucao",
]);

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo, null, 2), {
    status,
    headers: { ...CORS, "content-type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return json({ ok: false, erro: "use GET ou POST" }, 405);
  }

  const url = new URL(req.url);
  const chave = (
    req.headers.get("x-api-key") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    url.searchParams.get("chave") ??
    ""
  ).trim();

  if (!chave) {
    return json(
      {
        ok: false,
        erro: "informe a chave no cabecalho x-api-key",
        exemplo:
          'curl -H "x-api-key: jam_..." https://<projeto>.supabase.co/functions/v1/james-api',
      },
      401
    );
  }

  const recurso = (url.searchParams.get("recurso") ?? "tudo").trim();
  if (!RECURSOS.has(recurso)) {
    return json(
      {
        ok: false,
        erro: `recurso desconhecido: ${recurso}`,
        disponiveis: [...RECURSOS],
      },
      400
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceKey) {
    return json(
      { ok: false, erro: "funcao sem credenciais do Supabase" },
      500
    );
  }

  const resposta = await fetch(`${supabaseUrl}/rest/v1/rpc/james_dados`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
    },
    body: JSON.stringify({ chave, recurso }),
  });

  if (!resposta.ok) {
    return json(
      { ok: false, erro: `falha ao consultar o banco (${resposta.status})` },
      502
    );
  }

  const dados: unknown = await resposta.json();
  const corpo =
    dados && typeof dados === "object"
      ? (dados as Record<string, unknown>)
      : {};

  if (corpo.ok !== true) {
    return json(
      { ok: false, erro: corpo.erro ?? "chave invalida ou revogada" },
      401
    );
  }

  return json(corpo);
});
