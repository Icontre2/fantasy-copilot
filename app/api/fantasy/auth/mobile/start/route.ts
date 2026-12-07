import { createHash, randomBytes } from "node:crypto";
import { AUTH_CONFIG } from "@/src/server/laliga/config";
import { privateJson } from "@/src/server/http/responses";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const OAUTH_COOKIE = "llf_mobile_oauth";
/*
 * Quince minutos y no cinco: además de la app de iPhone, esto lo usa la vuelta
 * pegada a mano desde un ordenador (entrar en LALIGA, copiar la dirección,
 * volver y pegarla), que no cabe con holgura en cinco.
 */
const OAUTH_TTL_SECONDS = 15 * 60;

function base64url(input: Buffer | string): string {
  const buffer = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buffer.toString("base64url");
}

/**
 * `{ vuelta: "web" }` (panel de LigaLab): LALIGA devuelve a https://jwt.ms, que
 * deja el código a la vista para copiarlo. Sin cuerpo (app de iPhone): a
 * `authredirect://`, como siempre.
 */
export async function POST(request: Request) {
  let vuelta: "web" | "app" = "app";
  try {
    const body = (await request.json()) as { vuelta?: unknown };
    if (body?.vuelta === "web") vuelta = "web";
  } catch {
    // sin cuerpo: vuelta de la app
  }
  const redirectUri = vuelta === "web" ? AUTH_CONFIG.webRedirectUri : AUTH_CONFIG.redirectUri;
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(32).toString("base64url");

  const authorizeUrl = new URL(
    "https://login.laliga.es/laligadspprob2c.onmicrosoft.com/oauth2/v2.0/authorize",
  );
  authorizeUrl.search = new URLSearchParams({
    p: AUTH_CONFIG.refreshPolicy,
    client_id: AUTH_CONFIG.clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    scope: "openid offline_access",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    nonce: state,
  }).toString();

  const transient = base64url(JSON.stringify({ verifier, state, vuelta, issuedAt: Date.now() }));
  const response = privateJson({ authorizeUrl: authorizeUrl.toString() });
  response.headers.append(
    "Set-Cookie",
    `${OAUTH_COOKIE}=${transient}; Path=/api/fantasy/auth/mobile; Max-Age=${OAUTH_TTL_SECONDS}; HttpOnly; Secure; SameSite=Lax`,
  );
  return response;
}

export { OAUTH_COOKIE, OAUTH_TTL_SECONDS };
