"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { post } from "./api";
import type { Manager } from "./types";
import { ErrorBox } from "./ui";

/**
 * Conectar LALIGA con su login oficial, pegando a mano la dirección de vuelta.
 *
 * LALIGA ya no deja entrar con email y contraseña desde apps externas. Su login
 * sí devuelve a https://jwt.ms (una página pública de Microsoft que tiene
 * registrada), que se queda abierta con `?code=…` en la barra de direcciones.
 * Se copia, se pega aquí, el servidor la canjea con el código secreto que guardó
 * al empezar (`/api/fantasy/auth/mobile/start` → `/complete`) y queda abierta
 * la sesión. Vale en el móvil y en el ordenador.
 *
 * Todo en la MISMA app/navegador y en menos de 15 minutos: el código secreto del
 * intento va en una cookie de aquí. El código de LALIGA caduca en minutos.
 */
export function ConectarLaliga({ onLogin, abiertoAlEmpezar = false }: { onLogin: (manager: Manager) => void; abiertoAlEmpezar?: boolean }) {
  const [abierto, setAbierto] = useState(abiertoAlEmpezar);
  const [pegado, setPegado] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function abrirLogin() {
    setError(null);
    // La ventana se abre YA, en el mismo toque: si se abre después de una
    // espera, el navegador la toma por un anuncio y la bloquea.
    const ventana = window.open("about:blank", "_blank");
    try {
      const { authorizeUrl } = await post<{ authorizeUrl: string }>("/api/fantasy/auth/mobile/start", { vuelta: "web" });
      if (ventana) ventana.location.href = authorizeUrl;
      else window.location.href = authorizeUrl;
    } catch (caught) {
      ventana?.close();
      setError(caught instanceof Error ? caught.message : "No se pudo abrir el login de LALIGA.");
    }
  }

  async function conectar(texto: string = pegado) {
    if (!texto.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { manager } = await post<{ manager: Manager }>("/api/fantasy/auth/mobile/complete", { callbackUrl: texto });
      setPegado("");
      onLogin(manager);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo conectar con LALIGA.");
    } finally {
      setBusy(false);
    }
  }

  /** Lee el portapapeles y conecta en un solo toque (el navegador pide permiso para pegar). */
  async function pegarYConectar() {
    setError(null);
    try {
      const texto = await navigator.clipboard.readText();
      if (!texto.trim()) {
        setError("El portapapeles está vacío. Copia primero la dirección de la página de Microsoft.");
        return;
      }
      setPegado(texto);
      await conectar(texto);
    } catch {
      setError("No he podido leer el portapapeles. Mantén pulsado el cuadro de abajo, toca «Pegar» y luego «Conectar».");
    }
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="w-full rounded-2xl bg-[#17121f] px-4 py-4 text-sm font-black text-white shadow-sm">
        Entrar con el login oficial de LALIGA
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#7c3aed]/20 bg-[#f0eafe] p-4 text-[#17121f]">
      <div>
        <p className="text-sm font-bold text-[#4c1d95]">Entrar con el login oficial de LALIGA</p>
        <p className="mt-1 text-[11px] leading-4 text-[#6f6978]">
          Vale en el móvil y en el ordenador. Hazlo de seguido: la dirección caduca a los pocos minutos. La contraseña la
          escribes en la página de LALIGA, nunca aquí.
        </p>
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-[12px] leading-4 text-[#3d3747]">
        <li>Si quieres entrar luego con Google, pulsa antes «Continuar con Google» aquí arriba.</li>
        <li>
          <button type="button" onClick={abrirLogin} className="inline-flex items-center gap-1 font-bold text-[#6d28d9] underline underline-offset-2">
            Abre el login de LALIGA <ExternalLink size={12} />
          </button>{" "}
          y entra como siempre (email, Google, Apple…).
        </li>
        <li>
          Acabarás en una página de Microsoft (<strong>jwt.ms</strong>), a veces en blanco o con un error: es lo esperado, lo que
          importa es su dirección. Cópiala entera: en el iPhone, botón Compartir → Copiar (o mantén pulsada la barra → Copiar). Si
          LALIGA ya te recuerda, ni te pedirá la contraseña.
        </li>
        <li>Vuelve aquí y pulsa «Pegar y conectar».</li>
      </ol>
      <button type="button" onClick={pegarYConectar} disabled={busy} className="w-full rounded-xl bg-[#17121f] px-4 py-3 text-sm font-black text-white disabled:opacity-50">
        {busy ? "Conectando con LALIGA…" : "Pegar y conectar"}
      </button>
      <p className="text-center text-[11px] text-[#6f6978]">o pégala a mano aquí:</p>
      <textarea
        value={pegado}
        onChange={(event) => setPegado(event.target.value)}
        onPaste={(event) => {
          // Al pegar la dirección entera, se conecta sin tener que buscar el botón.
          const texto = event.clipboardData.getData("text");
          if (/code=/.test(texto)) { event.preventDefault(); setPegado(texto); void conectar(texto); }
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder="https://jwt.ms/?state=…&code=…"
        className="min-h-24 w-full resize-y rounded-xl border border-black/10 bg-white p-3 font-mono text-[11px] outline-none"
      />
      {error && <ErrorBox message={error} />}
      <button type="button" onClick={() => conectar()} disabled={busy || !pegado.trim()} className="w-full rounded-xl bg-[#7c3aed] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
        {busy ? "Conectando con LALIGA…" : "Conectar"}
      </button>
    </div>
  );
}
