import { errorJson, privateJson } from "@/src/server/http/responses";
import { requireSession } from "@/src/server/http/session-guard";
import { obtenerInforme } from "@/src/server/mercado/informe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/** GET /api/fantasy/mercado-laliga — el mercado de LALIGA entero, del último cambio de valores. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if ("response" in auth) return auth.response;
  try {
    return privateJson(await obtenerInforme());
  } catch (error) {
    return errorJson(error);
  }
}
