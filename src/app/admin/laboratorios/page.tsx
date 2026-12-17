"use client";

import { useEffect, useState } from "react";
import { Building2, Pencil, Power, Plus, X, Save } from "lucide-react";
import ShellDocente, { MENU_ADMIN } from "@/components/docente/ShellDocente";
import { mensajeError } from "@/lib/servicios/reservas";
import {
  cargarLaboratorios,
  crearLaboratorio,
  actualizarLaboratorio,
  desactivarLaboratorio,
  type Laboratorio,
} from "@/lib/servicios/laboratorios";

type FormLab = {
  id: string;
  capacidad: string;
  nombre: string;
  ubicacion: string;
};

const vacio: FormLab = { id: "", capacidad: "40", nombre: "", ubicacion: "" };

function normalizarId(valor: string) {
  return valor.trim();
}

export default function LaboratoriosAdmin() {
  const [lista, setLista] = useState<Laboratorio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [mostrarCrear, setMostrarCrear] = useState(false);
  const [nuevo, setNuevo] = useState<FormLab>(vacio);
  const [guardandoNuevo, setGuardandoNuevo] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [edit, setEdit] = useState<FormLab>(vacio);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);

  const cargar = async () => {
    const datos = await cargarLaboratorios(false);
    setLista(datos);
  };

  useEffect(() => {
    (async () => {
      try {
        await cargar();
      } catch (e) {
        setError(mensajeError(e));
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  const q = busqueda.trim().toLowerCase();
  const visibles = lista.filter((l) => {
    if (!q) return true;
    return [l.id, l.nombre ?? "", l.ubicacion ?? ""].some((x) => x.toLowerCase().includes(q));
  });

  const validar = (f: FormLab, requireId: boolean) => {
    const id = normalizarId(f.id);
    const capacidad = Number(f.capacidad);
    if (requireId && !id) return "El ID del laboratorio es obligatorio.";
    if (!Number.isFinite(capacidad) || !Number.isInteger(capacidad) || capacidad <= 0) {
      return "La capacidad debe ser un número entero mayor a 0.";
    }
    return "";
  };

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setAviso("");
    const msg = validar(nuevo, true);
    if (msg) { setError(msg); return; }
    setGuardandoNuevo(true);
    try {
      await crearLaboratorio({
        id: normalizarId(nuevo.id),
        capacidad: Number(nuevo.capacidad),
        nombre: nuevo.nombre,
        ubicacion: nuevo.ubicacion,
      });
      setNuevo(vacio);
      setMostrarCrear(false);
      setAviso("Laboratorio creado.");
      await cargar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardandoNuevo(false);
    }
  };

  const empezarEditar = (lab: Laboratorio) => {
    setEditandoId(lab.id);
    setEdit({
      id: lab.id,
      capacidad: String(lab.capacidad),
      nombre: lab.nombre ?? "",
      ubicacion: lab.ubicacion ?? "",
    });
    setError("");
    setAviso("");
  };

  const guardarEdicion = async (lab: Laboratorio) => {
    setError("");
    setAviso("");
    const msg = validar(edit, false);
    if (msg) { setError(msg); return; }
    setGuardandoId(lab.id);
    try {
      await actualizarLaboratorio(lab.id, {
        capacidad: Number(edit.capacidad),
        nombre: edit.nombre,
        ubicacion: edit.ubicacion,
        activo: lab.activo,
      });
      setEditandoId(null);
      setAviso("Laboratorio actualizado.");
      await cargar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardandoId(null);
    }
  };

  const toggleActivo = async (lab: Laboratorio) => {
    setError("");
    setAviso("");
    if (lab.activo) {
      const ok = window.confirm(
        `¿Desactivar el laboratorio ${lab.id}? No se eliminará: dejará de aparecer en los formularios, pero se conservará su historial.`,
      );
      if (!ok) return;
    }
    setGuardandoId(lab.id);
    try {
      if (lab.activo) {
        await desactivarLaboratorio(lab.id);
        setAviso(`Laboratorio ${lab.id} desactivado.`);
      } else {
        await actualizarLaboratorio(lab.id, {
          capacidad: lab.capacidad,
          nombre: lab.nombre,
          ubicacion: lab.ubicacion,
          activo: true,
        });
        setAviso(`Laboratorio ${lab.id} activado.`);
      }
      await cargar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardandoId(null);
    }
  };

  return (
    <ShellDocente menu={MENU_ADMIN}>
      <h1 className="dd-title">Laboratorios</h1>
      <p className="dd-subtitle">
        Crea, edita o desactiva laboratorios. Los laboratorios con historial no se eliminan, solo se desactivan.
      </p>

      <section className="dd-reservas">
        <div className="dd-card__actions" style={{ justifyContent: "space-between", flexWrap: "wrap", marginBottom: 12 }}>
          <div style={{ minWidth: 220, flex: 1 }}>
            <label htmlFor="buscar-lab" className="ss-label">Buscar</label>
            <input
              id="buscar-lab"
              className="input"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="ID, nombre o ubicación"
            />
          </div>
          <button
            type="button"
            className="dd-btn dd-btn--primary"
            onClick={() => { setMostrarCrear((v) => !v); setError(""); setAviso(""); }}
          >
            {mostrarCrear ? <X /> : <Plus />} {mostrarCrear ? "Cancelar" : "Nuevo laboratorio"}
          </button>
        </div>

        {error && <p className="ss-error" role="alert">{error}</p>}
        {aviso && <p className="ss-ok" role="status">{aviso}</p>}

        {mostrarCrear && (
          <form className="dd-card" onSubmit={crear} style={{ marginBottom: 14 }}>
            <div className="dd-card__top">
              <span className="dd-card__avatar"><Building2 size={20} /></span>
              <div className="dd-card__info">
                <h3 className="dd-card__name">Nuevo laboratorio</h3>
                <p className="dd-card__place">El ID no se puede cambiar después de crear el laboratorio.</p>
              </div>
            </div>

            <div className="ss-group">
              <label htmlFor="lab-id" className="ss-label">ID (código)</label>
              <input id="lab-id" className="input" value={nuevo.id} onChange={(e) => setNuevo({ ...nuevo, id: e.target.value })} placeholder="Ej: 205" required />
            </div>
            <div className="ss-group">
              <label htmlFor="lab-capacidad" className="ss-label">Capacidad</label>
              <input id="lab-capacidad" className="input" type="number" min={1} step={1} value={nuevo.capacidad} onChange={(e) => setNuevo({ ...nuevo, capacidad: e.target.value })} required />
            </div>
            <div className="ss-group">
              <label htmlFor="lab-nombre" className="ss-label">Nombre (opcional)</label>
              <input id="lab-nombre" className="input" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} placeholder="Ej: Laboratorio de redes" />
            </div>
            <div className="ss-group">
              <label htmlFor="lab-ubicacion" className="ss-label">Ubicación (opcional)</label>
              <input id="lab-ubicacion" className="input" value={nuevo.ubicacion} onChange={(e) => setNuevo({ ...nuevo, ubicacion: e.target.value })} placeholder="Ej: Edificio A, piso 2" />
            </div>

            <div className="dd-card__actions" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="dd-btn dd-btn--ghost" onClick={() => { setMostrarCrear(false); setNuevo(vacio); }}>
                Cancelar
              </button>
              <button type="submit" className="dd-btn dd-btn--primary" disabled={guardandoNuevo}>
                <Save /> {guardandoNuevo ? "Guardando..." : "Crear laboratorio"}
              </button>
            </div>
          </form>
        )}

        {cargando ? (
          <p className="dd-section-sub" style={{ marginTop: 14 }}>Cargando laboratorios...</p>
        ) : visibles.length === 0 ? (
          <div className="dd-empty" role="status">
            <span className="dd-empty__icon"><Building2 size={28} /></span>
            <p className="dd-empty__title">No hay laboratorios</p>
            <p className="dd-empty__text">
              {lista.length > 0 ? "Ningún laboratorio coincide con la búsqueda." : "Crea el primer laboratorio para empezar."}
            </p>
          </div>
        ) : (
          <div className="dd-list">
            {visibles.map((lab) => {
              const editando = editandoId === lab.id;
              return (
                <article key={lab.id} className="dd-card" data-estado={lab.activo ? "aprobado" : "rechazado"}>
                  <div className="dd-card__top">
                    <span className="dd-card__avatar"><Building2 size={20} /></span>
                    <div className="dd-card__info">
                      <h3 className="dd-card__name">
                        Laboratorio {lab.id}{lab.nombre ? ` — ${lab.nombre}` : ""}
                      </h3>
                      <p className="dd-card__place">
                        Capacidad: {lab.capacidad}
                        {lab.ubicacion ? ` · ${lab.ubicacion}` : ""}
                        {!lab.activo ? " · Inactivo" : ""}
                      </p>
                    </div>
                    <span className="dd-badge">{lab.activo ? "Activo" : "Inactivo"}</span>
                  </div>

                  {editando ? (
                    <>
                      <div className="ss-group">
                        <label htmlFor={`cap-${lab.id}`} className="ss-label">Capacidad</label>
                        <input id={`cap-${lab.id}`} className="input" type="number" min={1} step={1} value={edit.capacidad} onChange={(e) => setEdit({ ...edit, capacidad: e.target.value })} />
                      </div>
                      <div className="ss-group">
                        <label htmlFor={`nom-${lab.id}`} className="ss-label">Nombre (opcional)</label>
                        <input id={`nom-${lab.id}`} className="input" value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} />
                      </div>
                      <div className="ss-group">
                        <label htmlFor={`ubi-${lab.id}`} className="ss-label">Ubicación (opcional)</label>
                        <input id={`ubi-${lab.id}`} className="input" value={edit.ubicacion} onChange={(e) => setEdit({ ...edit, ubicacion: e.target.value })} />
                      </div>
                      <div className="dd-card__actions" style={{ justifyContent: "flex-end" }}>
                        <button type="button" className="dd-btn dd-btn--ghost" onClick={() => setEditandoId(null)}>
                          Cancelar
                        </button>
                        <button type="button" className="dd-btn dd-btn--primary" disabled={guardandoId === lab.id} onClick={() => guardarEdicion(lab)}>
                          <Save /> {guardandoId === lab.id ? "Guardando..." : "Guardar cambios"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="dd-card__actions" style={{ justifyContent: "flex-end" }}>
                      <button type="button" className="dd-btn dd-btn--ghost" onClick={() => empezarEditar(lab)}>
                        <Pencil /> Editar
                      </button>
                      <button
                        type="button"
                        className={lab.activo ? "dd-btn dd-btn--danger" : "dd-btn dd-btn--primary"}
                        disabled={guardandoId === lab.id}
                        onClick={() => toggleActivo(lab)}
                      >
                        <Power /> {guardandoId === lab.id ? "Guardando..." : lab.activo ? "Desactivar" : "Activar"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </ShellDocente>
  );
}
