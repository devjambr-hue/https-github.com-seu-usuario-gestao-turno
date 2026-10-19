/**
 * Detecta se o app está rodando dentro do Apps Script (Web App), onde temos
 * `google.script.run`, ou no desenvolvimento local (Node/Express + tRPC).
 * A folha de rota decide qual camada de dados usar — nunca muda em runtime.
 */
export const isGasRuntime =
  typeof window !== "undefined" &&
  typeof (window as { google?: { script?: unknown } }).google?.script !== "undefined";