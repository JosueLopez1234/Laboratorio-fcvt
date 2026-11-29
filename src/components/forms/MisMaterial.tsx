"use client";

import { useEffect, useState } from "react";
import { Package, Eye, Check, X, Clock } from "lucide-react";
import { cargarMisMateriales, type MaterialTec } from "@/lib/servicios/material";
import { mensajeError } from "@/lib/servicios/reservas";
import DetalleModal from "@/components/DetalleModal";

type Estado = MaterialTec["estado"];

const CSS_ESTADO: Record<Estado, string> = { pendiente: "pendiente", aprobada: "aprobado", rechazada: "rechazado" };
const BADGE: Record<Estado, { t: string; i: React.ReactNode }> = {
  pendiente: { t: "Pendiente", i: <Clock size={12} /> },
  aprobada: { t: "Aprobada", i: <Check size={12} /> },
  rechazada: { t: "Rechazada", i: <X size={12} /> },
};

function Tarjeta({ m }: { m: MaterialTec }) {
  const [abierto, setAbierto] = useState(false);
  const unidades = m.items.reduce((n, i) => n + i.cantidad, 0);
  return (
    <article className="dd-card" data-estado={CSS_ESTADO[m.estado]}>
      <div className="dd-card__top">
        <span className="dd-card__avatar"><Package size={20} /></span>
        <div className="dd-card__info">
          <h3 className="dd-card__name">Material para el Laboratorio {m.lab}</h3>
          <p className="dd-card__place">
            {unidades} {unidades === 1 ? "unidad" : "unidades"}, {m.carrera}, {m.periodo}
          </p>
        </div>
        <span className="dd-badge">{BADGE[m.estado].i}{BADGE[m.estado].t}</span>
      </div>

      <ul className="tt-meta" style={{ listStyle: "none", padding: 0 }}>
        {m.items.map((i) => <li key={i.material}>× {i.cantidad} {i.material}</li>)}
      </ul>
      <p className="tt-meta">Pedido el {m.fecha}</p>
      {m.estado === "rechazada" && m.motivo && <p className="tt-meta">Motivo del rechazo: {m.motivo}</p>}

      <div className="dd-card__actions">
        <button type="button" className="dd-btn dd-btn--ghost" onClick={() => setAbierto(true)}>
          <Eye /> Ver detalles
        </button>
      </div>

      {abierto && (
        <DetalleModal
          titulo={`Material · Laboratorio ${m.lab}`}
          onClose={() => setAbierto(false)}
          filas={[
            ["Laboratorio", `Laboratorio ${m.lab}`],
            ["Carrera", m.carrera],
            ["Período", m.periodo],
            ["Fecha", m.fecha],
            ["Materiales", m.items.map((i) => `${i.cantidad} × ${i.material}`).join(", ") || "—"],
            ["Justificación", m.justificacion ?? "Sin especificar"],
            ["Estado", BADGE[m.estado].t],
            ...(m.motivo ? [["Motivo del rechazo", m.motivo] as [string, string]] : []),
          ]}
        />
      )}
    </article>
  );
}

export default function MisMaterial() {
  const [items, setItems] = useState<MaterialTec[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const cargar = () =>
      cargarMisMateriales().then(setItems).catch((e) => setError(mensajeError(e)));
    cargar().finally(() => setCargando(false));
    const t = setInterval(() => { void cargar(); }, 30000);
    const alVolver = () => { if (document.visibilityState === "visible") void cargar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);

  if (cargando) return <p className="dd-section-sub" style={{ marginTop: 14 }}>Cargando solicitudes de material…</p>;
  if (error) return <p className="ss-error" role="alert">{error}</p>;
  if (items.length === 0) {
    return (
      <div className="dd-empty" role="status">
        <span className="dd-empty__icon"><Package size={28} /></span>
        <p className="dd-empty__title">Aún no pediste material</p>
        <p className="dd-empty__text">Cuando solicites material, aparecerá aquí con su estado.</p>
      </div>
    );
  }
  return (
    <div className="dd-list">
      {items.map((m) => <Tarjeta key={m.id} m={m} />)}
    </div>
  );
}