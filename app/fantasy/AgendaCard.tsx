"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { agenda } from "./agenda";
import { useDificultad } from "./difficulty";

/** «Los próximos días»: cierre de cláusulas, inicio y fin de jornada. Reglas en `agenda.ts`. */
export function AgendaCard() {
  const dificultad = useDificultad();
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setAhora(new Date()), 60_000); return () => clearInterval(id); }, []);
  if (!dificultad) return null;
  const enCurso = dificultad.finEnCurso ? dificultad.week : null;
  const hitos = agenda(dificultad.proxima, dificultad.finEnCurso, enCurso, ahora);
  if (hitos.length === 0) return null;
  const dia = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }).toUpperCase();
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  return <section className="rounded-[28px] border border-white/[.08] bg-white/[.045] p-4">
    <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-[#a78bfa]"><CalendarDays size={15}/>Los próximos días</p>
    <ol className="relative space-y-4 border-l border-[#7c3aed]/40 pl-5">
      {hitos.map((h) => <li key={h.titulo} className="relative">
        <span className="absolute -left-[27px] top-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#8b5cf6] bg-[#0b0b0d]" />
        <p className="text-sm font-black text-white">{dia(h.cuando)} · {hora(h.cuando)}</p>
        <p className="text-[13px] font-semibold text-white/90">{h.titulo}</p>
        <p className="text-[12px] leading-4 text-neutral-400">{h.texto}</p>
      </li>)}
    </ol>
  </section>;
}
