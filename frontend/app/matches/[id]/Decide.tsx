"use client";
import { useState } from "react";
import { API } from "@/lib/api";

export default function Decide({ id, stare }: { id: number; stare: string }) {
  const [cine, setCine] = useState("");
  const [motiv, setMotiv] = useState("");
  const [msg, setMsg] = useState("");

  async function send(nou: "confirmat" | "respins") {
    if (!cine.trim()) { setMsg("Scrie cine ești."); return; }
    const r = await fetch(`${API}/matches/${id}/decision`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stare: nou, cine, motiv }),
    });
    setMsg(r.ok ? `Salvat: ${nou}. Nu s-a trimis nimic către nicio societate.` : "Eroare la salvare.");
    if (r.ok) setTimeout(() => location.reload(), 600);
  }

  return (
    <section className="rounded border bg-white p-4 text-sm space-y-3">
      <h2 className="font-semibold">Decizie (acum: {stare})</h2>
      <div className="flex gap-2">
        <input className="rounded border p-2" placeholder="Numele tău" value={cine} onChange={(e) => setCine(e.target.value)} />
        <input className="flex-1 rounded border p-2" placeholder="Motiv (opțional)" value={motiv} onChange={(e) => setMotiv(e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <button onClick={() => send("respins")} className="rounded border border-red-300 px-4 py-2 text-red-700">Respinge</button>
        <button onClick={() => send("confirmat")} className="rounded bg-gray-900 px-4 py-2 text-white">Confirmă</button>
        {stare === "confirmat" && <a className="text-blue-700 underline" href={`${API}/matches/${id}/dosar`} target="_blank">Schiță dosar</a>}
        <span className="text-gray-600">{msg}</span>
      </div>
    </section>
  );
}
