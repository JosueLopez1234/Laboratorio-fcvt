"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Users, Check, Clock } from "lucide-react";
import ShellDocente, { MENU_ADMIN } from "@/components/docente/ShellDocente";
import { supabase } from "@/lib/servicios/supabase";
import { mensajeError } from "@/lib/servicios/reservas";
import {
  cargarPerfiles, cambiarRol, sugerirRol, ROLES, NOMBRE_ROL,
  type PerfilAdmin, type Rol,
} from "@/lib/perfil/usuarios";

type Filtro = "nuevos" | "todos" | Rol;
const FILTROS: { id: Filtro; t: string }[] = [
  { id: "nuevos", t: "Por asignar" },
  { id: "todos", t: "Todos" },
  { id: "estudiante", t: "Estudiantes" },
  { id: "docente", t: "Docentes" },
  { id: "tecnico", t: "Técnicos" },
  { id: "admin", t: "Admins" },
];

const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

export default function Usuarios() {
  const router = useRouter();
  const [miId, setMiId] = useState("");
  const [esAdmin, setEsAdmin] = useState<boolean | null>(null);
  const [lista, setLista] = useState<PerfilAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("nuevos");
  const [busqueda, setBusqueda] = useState("");
  const [sel, setSel] = useState<Record<string, Rol>>({});
  const [guardando, setGuardando] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { setEsAdmin(false); return; }
        setMiId(user.id);
        const { data } = await supabase.from("perfiles").select("rol").eq("id", user.id).single();
        const admin = data?.rol === "admin";
        setEsAdmin(admin);
        if (admin) setLista(await cargarPerfiles());
      } catch (e) {
        setError(mensajeError(e));
        setEsAdmin(false);
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  // Un no-admin vuelve al inicio sin ver ningún menú
  useEffect(() => {
    if (esAdmin === false) router.replace("/");
  }, [esAdmin, router]);

  const contar = (f: Filtro) =>
    f === "todos" ? lista.length
      : f === "nuevos" ? lista.filter((p) => !p.rolAsignado).length
        : lista.filter((p) => p.rol === f).length;

  const q = busqueda.trim().toLowerCase();
  const visibles = lista
    .filter((p) => (filtro === "todos" ? true : filtro === "nuevos" ? !p.rolAsignado : p.rol === filtro))
    .filter((p) => !q || [p.nombre, p.correo, p.cedula].some((x) => (x ?? "").toLowerCase().includes(q)));

  const guardar = async (p: PerfilAdmin) => {
    const rol = sel[p.id] ?? p.rol;
    if ((rol === "tecnico" || rol === "admin") && rol !== p.rol) {
      const ok = window.confirm(
        `¿Dar el rol de ${NOMBRE_ROL[rol]} a ${p.nombre || p.correo}? Tendrá acceso a datos de todos los usuarios.`,
      );
      if (!ok) return;
    }
    setGuardando(p.id);
    setError("");
    try {
      await cambiarRol(p.id, rol);
      setLista((xs) => xs.map((x) => (x.id === p.id ? { ...x, rol, rolAsignado: true } : x)));
      setSel((s) => { const n = { ...s }; delete n[p.id]; return n; });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(null);
    }
  };

  // Después de TODOS los hooks
  if (esAdmin !== true) {
    return <p className="dd-section-sub" style={{ padding: 24 }}>Comprobando permisos…</p>;
  }

  return (
    <ShellDocente menu={MENU_ADMIN}>
      <h1 className="dd-title">Usuarios y roles</h1>
      <p className="dd-subtitle">Asigna si cada persona que ingresa es estudiante, docente o técnico.</p>

      <section className="dd-reservas">
        <div className="dd-chips" role="tablist" aria-label="Filtrar usuarios">
          {FILTROS.map((f) => (
            <button key={f.id} role="tab" aria-selected={filtro === f.id}
              className={`dd-chip ${filtro === f.id ? "is-active" : ""}`}
              onClick={() => setFiltro(f.id)}>
              {f.t} ({contar(f.id)})
            </button>
          ))}
        </div>

        <div className="tt-search">
          <label htmlFor="busqueda-usuarios" className="ss-label">Buscar</label>
          <input id="busqueda-usuarios" className="input" value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, correo o cédula" />
        </div>

        {error && <p className="ss-error" role="alert">{error}</p>}

        {cargando ? (
          <p className="dd-section-sub" style={{ marginTop: 14 }}>Cargando usuarios…</p>
        ) : visibles.length === 0 ? (
          <div className="dd-empty" role="status">
            <span className="dd-empty__icon"><Users size={28} /></span>
            <p className="dd-empty__title">No hay usuarios</p>
            <p className="dd-empty__text">
              {filtro === "nuevos" ? "No hay usuarios pendientes de asignar." : "Ningún usuario coincide con el filtro."}
            </p>
          </div>
        ) : (
          <div className="dd-list">
            {visibles.map((p) => {
              const rolElegido = sel[p.id] ?? p.rol;
              const sugerido = !p.rolAsignado ? sugerirRol(p.correo) : null;
              const soyYo = p.id === miId;
              const hayCambio = rolElegido !== p.rol || !p.rolAsignado;
              return (
                <article key={p.id} className="dd-card" data-estado={p.rolAsignado ? "aprobado" : "pendiente"}>
                  <div className="dd-card__top">
                    <span className="dd-card__avatar"><Users size={20} /></span>
                    <div className="dd-card__info">
                      <h3 className="dd-card__name">{p.nombre || "Sin nombre"}{soyYo ? " (tú)" : ""}</h3>
                      <p className="dd-card__place">
                        {p.correo ?? "Sin correo"}{p.cedula ? ` · C.I. ${p.cedula}` : ""} · Registrado el {fechaCorta(p.creadoEn)}
                      </p>
                    </div>
                    <span className="dd-badge">
                      {p.rolAsignado ? <Check size={12} /> : <Clock size={12} />}
                      {p.rolAsignado ? NOMBRE_ROL[p.rol] : "Por asignar"}
                    </span>
                  </div>

                  {sugerido && sugerido !== rolElegido && (
                    <p className="tt-meta">
                      Sugerido por el correo: <strong>{NOMBRE_ROL[sugerido]}</strong>{" "}
                      <button type="button" className="ss-link"
                        onClick={() => setSel((s) => ({ ...s, [p.id]: sugerido }))}>
                        Usar
                      </button>
                    </p>
                  )}

                  <div className="dd-card__actions" style={{ flexWrap: "wrap" }}>
                    <div style={{ minWidth: 180, flex: 1 }}>
                      <label htmlFor={`rol-${p.id}`} className="ss-label">Rol</label>
                      <select id={`rol-${p.id}`} className="input" value={rolElegido} disabled={soyYo}
                        onChange={(e) => setSel((s) => ({ ...s, [p.id]: e.target.value as Rol }))}>
                        {ROLES.map((r) => <option key={r.id} value={r.id}>{r.t}</option>)}
                      </select>
                    </div>
                    <button type="button" className="dd-btn dd-btn--primary"
                      disabled={soyYo || !hayCambio || guardando === p.id}
                      style={soyYo || !hayCambio ? { opacity: 0.5, cursor: "not-allowed" } : undefined}
                      onClick={() => guardar(p)}>
                      <Check /> {guardando === p.id ? "Guardando…" : p.rolAsignado ? "Cambiar rol" : "Confirmar rol"}
                    </button>
                  </div>
                  {soyYo && <p className="tt-meta">No puedes cambiar tu propio rol.</p>}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </ShellDocente>
  );
}