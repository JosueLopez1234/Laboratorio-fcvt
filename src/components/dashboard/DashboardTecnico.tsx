"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Monitor, Package, Wrench, Eye, Check, X, Clock, ClipboardCheck, ArrowLeftRight } from "lucide-react";
import ShellDocente, { MENU_TECNICO, MENU_ADMIN } from "@/components/docente/ShellDocente";
import {
  cargarSolicitudes, responderReserva, mensajeError, fechaLarga,
  type SolicitudTec,
} from "@/lib/servicios/reservas";
import { cargarMaterialTec, responderMaterial, type MaterialTec } from "@/lib/servicios/material";
import { cargarPrestamos } from "@/lib/servicios/prestamos";
import DetalleModal from "@/components/DetalleModal";
import { contarPendientes } from "@/lib/notificaciones/pendientes";
import { useAuth } from "@/lib/perfil/auth";

type Estado = SolicitudTec["estado"];

const etiqueta = (estado: Estado) =>
  estado === "pendiente"
    ? { t: "Pendiente", i: <Clock size={12} /> }
    : estado === "rechazado"
      ? { t: "Rechazada", i: <X size={12} /> }
      : { t: "Aprobada", i: <Check size={12} /> };

type Filtro = "todas" | Estado;
const FILTROS: { id: Filtro; t: string }[] = [
  { id: "todas", t: "Todas" },
  { id: "pendiente", t: "Pendientes" },
  { id: "aprobado", t: "Aprobadas" },
  { id: "rechazado", t: "Rechazadas" },
];

/* El material usa aprobada/rechazada; se unifica para compartir filtros */
const estadoMat = (e: MaterialTec["estado"]): Estado =>
  e === "aprobada" ? "aprobado" : e === "rechazada" ? "rechazado" : "pendiente";

function Tarjeta({
  s, ocupado, onCambiar,
}: { s: SolicitudTec; ocupado: boolean; onCambiar: (id: string, e: "aprobada" | "rechazada") => void }) {
  const [abierto, setAbierto] = useState(false);
  const e = etiqueta(s.estado);
  return (
    <article className="dd-card" data-estado={s.estado}>
      <div className="dd-card__top">
        <span className="dd-card__avatar"><Monitor size={20} /></span>
        <div className="dd-card__info">
          <h3 className="dd-card__name">Laboratorio {s.lab}</h3>
          <p className="dd-card__place">{fechaLarga(s.fecha)}, {s.inicio} - {s.fin}, {s.est} estudiantes</p>
        </div>
        <span className="dd-badge">{e.i}{e.t}</span>
      </div>
      <p className="tt-meta">
        {s.tipo === "especial" ? "Solicitud especial de " : s.tipo === "examen" ? "Examen solicitado por " : "Solicitado por "}
        {s.docente} ({s.rol === "estudiante" ? "Estudiante" : "Docente"})
      </p>
      {s.tipo === "especial" && s.motivoEspecial && (
        <p className="tt-meta"><strong>Motivo:</strong> {s.motivoEspecial}</p>
      )}
      {s.estado === "rechazado" && s.motivo && <p className="tt-meta">Motivo del rechazo: {s.motivo}</p>}
      <div className="dd-card__actions">
        <button type="button" className="dd-btn dd-btn--ghost" onClick={() => setAbierto(true)}>
          <Eye /> Ver detalles
        </button>
        {s.estado === "pendiente" && (
          <div className="tt-btns">
            <button className="dd-btn dd-btn--danger" disabled={ocupado} onClick={() => onCambiar(s.id, "rechazada")}>
              <X /> Rechazar
            </button>
            <button className="dd-btn dd-btn--primary" disabled={ocupado} onClick={() => onCambiar(s.id, "aprobada")}>
              <Check /> Aprobar
            </button>
          </div>
        )}
      </div>

      {abierto && (
        <DetalleModal
          titulo={`Laboratorio ${s.lab}`}
          onClose={() => setAbierto(false)}
          filas={[
            ["Solicitante", `${s.docente} (${s.rol === "estudiante" ? "Estudiante" : "Docente"})`],
            ["Tipo", s.tipo === "especial" ? "Especial (estudiante)" : s.tipo === "examen" ? "Examen (docente)" : "Clase (docente)"],
            ["Laboratorio", `Laboratorio ${s.lab}`],
            ["Fecha", fechaLarga(s.fecha)],
            ["Horario", `${s.inicio} - ${s.fin}`],
            ["Personas", String(s.est)],
            ["Estado", e.t],
            ...(s.motivoEspecial ? [["Motivo especial", s.motivoEspecial] as [string, string]] : []),
            ...(s.motivo ? [["Motivo del rechazo", s.motivo] as [string, string]] : []),
          ]}
        />
      )}
    </article>
  );
}

function TarjetaMaterial({
  m, ocupado, onCambiar,
}: { m: MaterialTec; ocupado: boolean; onCambiar: (id: string, e: "aprobada" | "rechazada") => void }) {
  const [abierto, setAbierto] = useState(false);
  const est = estadoMat(m.estado);
  const e = etiqueta(est);
  const unidades = m.items.reduce((n, i) => n + i.cantidad, 0);
  return (
    <article className="dd-card" data-estado={est}>
      <div className="dd-card__top">
        <span className="dd-card__avatar"><Package size={20} /></span>
        <div className="dd-card__info">
          <h3 className="dd-card__name">Material para el Laboratorio {m.lab}</h3>
          <p className="dd-card__place">{unidades} {unidades === 1 ? "unidad" : "unidades"}, {m.carrera}, {m.periodo}</p>
        </div>
        <span className="dd-badge">{e.i}{e.t}</span>
      </div>
      <ul className="tt-meta" style={{ listStyle: "none", padding: 0 }}>
        {m.items.map((i) => <li key={i.material}>× {i.cantidad} {i.material}</li>)}
      </ul>
      {m.justificacion && <p className="tt-meta">Justificación: {m.justificacion}</p>}
      <p className="tt-meta">Pedido el {m.fecha} por {m.docente} (Docente)</p>
      {est === "rechazado" && m.motivo && <p className="tt-meta">Motivo del rechazo: {m.motivo}</p>}
      <div className="dd-card__actions">
        <button type="button" className="dd-btn dd-btn--ghost" onClick={() => setAbierto(true)}>
          <Eye /> Ver detalles
        </button>
        {est === "pendiente" && (
          <div className="tt-btns">
            <button className="dd-btn dd-btn--danger" disabled={ocupado} onClick={() => onCambiar(m.id, "rechazada")}>
              <X /> Rechazar
            </button>
            <button className="dd-btn dd-btn--primary" disabled={ocupado} onClick={() => onCambiar(m.id, "aprobada")}>
              <Check /> Aprobar
            </button>
          </div>
        )}
      </div>

      {abierto && (
        <DetalleModal
          titulo={`Material · Laboratorio ${m.lab}`}
          onClose={() => setAbierto(false)}
          filas={[
            ["Solicitante", `${m.docente} (Docente)`],
            ["Laboratorio", `Laboratorio ${m.lab}`],
            ["Carrera", m.carrera],
            ["Período", m.periodo],
            ["Fecha", m.fecha],
            ["Materiales", m.items.map((i) => `${i.cantidad} × ${i.material}`).join(", ") || "—"],
            ["Justificación", m.justificacion ?? "Sin especificar"],
            ["Estado", e.t],
            ...(m.motivo ? [["Motivo del rechazo", m.motivo] as [string, string]] : []),
          ]}
        />
      )}
    </article>
  );
}

export default function DashboardTecnico() {
  const { perfil } = useAuth();
  // El admin ve también "Usuarios" en el panel de servicios
  const menu = perfil?.rol === "admin" ? MENU_ADMIN : MENU_TECNICO;

  const [items, setItems] = useState<SolicitudTec[]>([]);
  const [material, setMaterial] = useState<MaterialTec[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [fallas, setFallas] = useState(0);
  const [prestamosActivos, setPrestamosActivos] = useState(0);

  const cargarTodo = () =>
    Promise.all([cargarSolicitudes(), cargarMaterialTec(), contarPendientes(), cargarPrestamos()])
      .then(([s, m, c, p]) => {
        setItems(s);
        setMaterial(m);
        setFallas(c.fallas);
        setPrestamosActivos(p.filter((x) => x.estado === "prestado").length);
      })
      .catch((e) => setError(mensajeError(e)));

  useEffect(() => {
    cargarTodo().finally(() => setCargando(false));
    const t = setInterval(() => { void cargarTodo(); }, 30000);
    const alVolver = () => { if (document.visibilityState === "visible") void cargarTodo(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);

  const cambiar = async (id: string, estado: "aprobada" | "rechazada") => {
    setError(""); setOcupado(id);
    try {
      await responderReserva(id, estado);
      setItems((xs) =>
        xs.map((x) => (x.id === id ? { ...x, estado: estado === "aprobada" ? "aprobado" : "rechazado" } : x)),
      );
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(null);
    }
  };

  const cambiarMaterial = async (id: string, estado: "aprobada" | "rechazada") => {
    setError(""); setOcupado(id);
    try {
      await responderMaterial(id, estado);
      setMaterial((xs) => xs.map((x) => (x.id === id ? { ...x, estado } : x)));
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(null);
    }
  };

  const matVisibles = (f: Filtro) => (f === "todas" ? material : material.filter((m) => estadoMat(m.estado) === f));
  const contar = (f: Filtro) =>
    (f === "todas" ? items.length : items.filter((i) => i.estado === f).length) + matVisibles(f).length;
  const visibles = filtro === "todas" ? items : items.filter((i) => i.estado === filtro);
  const visiblesMat = matVisibles(filtro);

  const pendLab = items.filter((i) => i.estado === "pendiente").length;
  const pendMat = material.filter((m) => m.estado === "pendiente").length;

  const resumen = [
    { t: "Laboratorios", n: pendLab, icono: <Monitor size={20} /> },
    { t: "Material", n: pendMat, icono: <Package size={20} /> },
    { t: "Préstamos", n: prestamosActivos, icono: <ArrowLeftRight size={20} /> },
    { t: "Fallas", n: fallas, icono: <Wrench size={20} /> },
  ];
  const porAtender = pendLab + pendMat + fallas;
  const hayAlgo = visibles.length + visiblesMat.length > 0;

  return (
    <ShellDocente menu={menu}>
      <h1 className="dd-title">¡Bienvenido!</h1>
      <p className="dd-subtitle">Revisa las solicitudes y fallas de los laboratorios.</p>

      <section className="tt-stats" aria-label="Resumen de pendientes">
        <div className="tt-stat tt-stat--main">
          <span className="tt-stat__icon"><ClipboardCheck size={20} /></span>
          <div>
            <p className="tt-stat__n">{porAtender}</p>
            <p className="tt-stat__t">Por atender</p>
          </div>
        </div>
        {resumen.map((r) => (
          <div key={r.t} className="tt-stat">
            <span className="tt-stat__icon">{r.icono}</span>
            <div>
              <p className="tt-stat__n">{r.n}</p>
              <p className="tt-stat__t">{r.t}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Solo móvil */}
      <section className="dd-services">
        <h2 className="dd-section-title">Panel de servicios</h2>
        <p className="dd-section-sub">¿Qué necesitas hacer?</p>
        <div className="dd-services__grid">
          {menu.map(({ href, t, i: Icon }) => (
            <Link key={href} href={href} className="dd-service">
              <span className="dd-service__icon"><Icon size={20} /></span>{t}
            </Link>
          ))}
        </div>
      </section>

      <section className="dd-reservas">
        <div className="dd-reservas__head">
          <h2 className="dd-section-title">Solicitudes</h2>
        </div>
        <div className="dd-chips" role="tablist" aria-label="Filtrar solicitudes">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filtro === f.id}
              className={`dd-chip ${filtro === f.id ? "is-active" : ""}`}
              onClick={() => setFiltro(f.id)}
            >
              {f.t} ({contar(f.id)})
            </button>
          ))}
        </div>

        {error && <p className="ss-error" role="alert">{error}</p>}

        {cargando ? (
          <p className="dd-section-sub" style={{ marginTop: 14 }}>Cargando solicitudes…</p>
        ) : !hayAlgo ? (
          <div className="dd-empty" role="status">
            <span className="dd-empty__icon"><ClipboardCheck size={28} /></span>
            <p className="dd-empty__title">No hay solicitudes</p>
            <p className="dd-empty__text">
              {items.length + material.length > 0
                ? "No hay solicitudes con este estado."
                : "Cuando un docente o estudiante envíe algo, aparecerá aquí."}
            </p>
          </div>
        ) : (
          <div className="dd-list">
            {visibles.map((s) => (
              <Tarjeta key={`l-${s.id}`} s={s} ocupado={ocupado === s.id} onCambiar={cambiar} />
            ))}
            {visiblesMat.map((m) => (
              <TarjetaMaterial key={`m-${m.id}`} m={m} ocupado={ocupado === m.id} onCambiar={cambiarMaterial} />
            ))}
          </div>
        )}
      </section>
    </ShellDocente>
  );
}