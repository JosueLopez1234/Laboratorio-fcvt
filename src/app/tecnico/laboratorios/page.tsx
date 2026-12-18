
"use client";

import { useCallback, useEffect, useState } from "react";
import ShellDocente, {
  MENU_TECNICO,
} from "@/components/docente/ShellDocente";

import {
  listarLaboratorios,
  crearLaboratorio,
  cambiarEstadoLaboratorio,
  listarMantenimientos,
  crearMantenimiento,
  actualizarEstadoMantenimiento,
  type Laboratorio,
  type Mantenimiento,
} from "@/lib/servicios/laboratorios";

const BLOQUES = ["B15", "B10", "B16", "Finca Lodana"];

export default function LaboratoriosPage() {
  const [laboratorios, setLaboratorios] = useState<Laboratorio[]>([]);
  const [mantenimientos, setMantenimientos] = useState<Mantenimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState("");
  const [mostrarNuevo, setMostrarNuevo] = useState(false);
  const [mostrarMantenimiento, setMostrarMantenimiento] = useState(false);
  const [laboratorioSeleccionado, setLaboratorioSeleccionado] =
    useState("");

  const [nuevo, setNuevo] = useState({
    nombre: "",
    ubicacion: "B15",
    capacidad: 40,
  });

  const [mantenimiento, setMantenimiento] = useState({
    laboratorio_id: "",
    tipo: "Preventivo" as "Preventivo" | "Correctivo",
    descripcion: "",
    fecha: new Date().toISOString().slice(0, 10),
    fecha_proximo: "",
    observaciones: "",
  });

  const cargarDatos = useCallback(async () => {
    try {
      setCargando(true);
      const [labs, historial] = await Promise.all([
        listarLaboratorios(),
        listarMantenimientos(),
      ]);
      setLaboratorios(labs);
      setMantenimientos(historial);
    } catch (error) {
      setMensaje(
        error instanceof Error ? error.message : "Error al cargar los datos."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  async function guardarLaboratorio(e: React.FormEvent) {
    e.preventDefault();
    try {
      const id =
        nuevo.ubicacion.replace(/\s+/g, "-").toUpperCase() +
        "-" +
        nuevo.nombre.trim().normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .toUpperCase();

      await crearLaboratorio({
        id,
        nombre: nuevo.nombre.trim(),
        ubicacion: nuevo.ubicacion,
        capacidad: nuevo.capacidad,
      });

      setMensaje("Laboratorio agregado correctamente.");
      setNuevo({ nombre: "", ubicacion: "B15", capacidad: 40 });
      setMostrarNuevo(false);
      await cargarDatos();
    } catch (error) {
      setMensaje(
        error instanceof Error ? error.message : "No se pudo crear el laboratorio."
      );
    }
  }

  async function guardarMantenimiento(e: React.FormEvent) {
    e.preventDefault();
    try {
      await crearMantenimiento(mantenimiento);
      setMensaje("Mantenimiento registrado correctamente.");
      setMantenimiento({
        laboratorio_id: "",
        tipo: "Preventivo",
        descripcion: "",
        fecha: new Date().toISOString().slice(0, 10),
        fecha_proximo: "",
        observaciones: "",
      });
      setMostrarMantenimiento(false);
      await cargarDatos();
    } catch (error) {
      setMensaje(
        error instanceof Error ? error.message : "No se pudo registrar el mantenimiento."
      );
    }
  }

  async function cambiarEstado(id: string, activo: boolean) {
    try {
      await cambiarEstadoLaboratorio(id, activo);
      setMensaje("Estado del laboratorio actualizado.");
      await cargarDatos();
    } catch (error) {
      setMensaje(
        error instanceof Error ? error.message : "No se pudo actualizar."
      );
    }
  }

  async function cambiarEstadoMant(id: string, estado: Mantenimiento["estado"]) {
    try {
      await actualizarEstadoMantenimiento(id, estado);
      setMensaje("Estado del mantenimiento actualizado.");
      await cargarDatos();
    } catch (error) {
      setMensaje(
        error instanceof Error ? error.message : "No se pudo actualizar."
      );
    }
  }

  const laboratoriosVisibles = laboratorios.filter(
    (lab) => lab.activo
  );

  return (
    <ShellDocente menu={MENU_TECNICO}>
      <div style={estilos.contenedor}>
        <div style={estilos.encabezado}>
          <div>
            <h1 style={estilos.titulo}>Gestión de laboratorios</h1>
            <p style={estilos.subtitulo}>
              Administración de espacios y mantenimiento de laboratorios.
            </p>
          </div>

          <div style={estilos.botones}>
            <button
              style={estilos.botonSecundario}
              onClick={() => setMostrarNuevo(!mostrarNuevo)}
            >
              + Agregar laboratorio
            </button>
            <button
              style={estilos.botonPrincipal}
              onClick={() => setMostrarMantenimiento(!mostrarMantenimiento)}
            >
              + Registrar mantenimiento
            </button>
          </div>
        </div>

        {mensaje && (
          <div style={estilos.mensaje}>
            {mensaje}
            <button
              onClick={() => setMensaje("")}
              style={estilos.cerrar}
            >
              ×
            </button>
          </div>
        )}

        {mostrarNuevo && (
          <form onSubmit={guardarLaboratorio} style={estilos.formulario}>
            <h2>Agregar laboratorio</h2>

            <label>Nombre del laboratorio</label>
            <input
              required
              value={nuevo.nombre}
              onChange={(e) =>
                setNuevo({ ...nuevo, nombre: e.target.value })
              }
              placeholder="Ej. Laboratorio de Microbiología"
              style={estilos.input}
            />

            <label>Bloque o ubicación</label>
            <select
              value={nuevo.ubicacion}
              onChange={(e) =>
                setNuevo({ ...nuevo, ubicacion: e.target.value })
              }
              style={estilos.input}
            >
              {BLOQUES.map((bloque) => (
                <option key={bloque}>{bloque}</option>
              ))}
            </select>

            <label>Capacidad</label>
            <input
              type="number"
              min="1"
              required
              value={nuevo.capacidad}
              onChange={(e) =>
                setNuevo({ ...nuevo, capacidad: Number(e.target.value) })
              }
              style={estilos.input}
            />

            <button type="submit" style={estilos.botonPrincipal}>
              Guardar laboratorio
            </button>
          </form>
        )}

        {mostrarMantenimiento && (
          <form onSubmit={guardarMantenimiento} style={estilos.formulario}>
            <h2>Registrar mantenimiento</h2>

            <label>Laboratorio</label>
            <select
              required
              value={mantenimiento.laboratorio_id}
              onChange={(e) =>
                setMantenimiento({
                  ...mantenimiento,
                  laboratorio_id: e.target.value,
                })
              }
              style={estilos.input}
            >
              <option value="">Seleccionar laboratorio</option>
              {laboratoriosVisibles.map((lab) => (
                <option key={lab.id} value={lab.id}>
                  {lab.ubicacion} - {lab.nombre}
                </option>
              ))}
            </select>

            <label>Tipo de mantenimiento</label>
            <select
              style={estilos.input}
              value={mantenimiento.tipo}
              onChange={(e) =>
                setMantenimiento({
                  ...mantenimiento,
                  tipo: e.target.value as "Preventivo" | "Correctivo",
                })
              }
            >
              <option value="Preventivo">Preventivo</option>
              <option value="Correctivo">Correctivo</option>
            </select>

            <label>Descripción del trabajo</label>
            <textarea
              required
              style={estilos.input}
              value={mantenimiento.descripcion}
              onChange={(e) =>
                setMantenimiento({
                  ...mantenimiento,
                  descripcion: e.target.value,
                })
              }
            />

            <label>Fecha</label>
            <input
              type="date"
              required
              style={estilos.input}
              value={mantenimiento.fecha}
              onChange={(e) =>
                setMantenimiento({
                  ...mantenimiento,
                  fecha: e.target.value,
                })
              }
            />

            <label>Próximo mantenimiento (opcional)</label>
            <input
              type="date"
              min={mantenimiento.fecha}
              style={estilos.input}
              value={mantenimiento.fecha_proximo}
              onChange={(e) =>
                setMantenimiento({
                  ...mantenimiento,
                  fecha_proximo: e.target.value,
                })
              }
            />

            <label>Observaciones (opcional)</label>
            <textarea
              style={estilos.input}
              value={mantenimiento.observaciones}
              onChange={(e) =>
                setMantenimiento({
                  ...mantenimiento,
                  observaciones: e.target.value,
                })
              }
            />

            <button type="submit" style={estilos.botonPrincipal}>
              Guardar mantenimiento
            </button>
          </form>
        )}

        <div style={estilos.resumen}>
          <div style={estilos.tarjeta}>
            <strong>{laboratoriosVisibles.length}</strong>
            <span>Laboratorios activos</span>
          </div>
          <div style={estilos.tarjeta}>
            <strong>{mantenimientos.length}</strong>
            <span>Mantenimientos registrados</span>
          </div>
          <div style={estilos.tarjeta}>
            <strong>
              {mantenimientos.filter((m) => m.estado === "Pendiente").length}
            </strong>
            <span>Pendientes</span>
          </div>
        </div>

        {cargando ? (
          <p>Cargando laboratorios...</p>
        ) : (
          BLOQUES.map((bloque) => {
            const labs = laboratorios.filter(
              (lab) => lab.ubicacion === bloque
            );

            return (
              <section key={bloque} style={estilos.seccion}>
                <h2 style={estilos.bloque}>{bloque}</h2>

                {labs.length === 0 ? (
                  <p>No hay laboratorios registrados en este bloque.</p>
                ) : (
                  <div style={estilos.grid}>
                    {labs.map((lab) => (
                      <article key={lab.id} style={estilos.laboratorio}>
                        <div>
                          <span
                            style={{
                              ...estilos.estado,
                              background: lab.activo ? "#dcfce7" : "#fee2e2",
                              color: lab.activo ? "#166534" : "#991b1b",
                            }}
                          >
                            {lab.activo ? "Activo" : "Inactivo"}
                          </span>
                          <h3>{lab.nombre}</h3>
                          <p>Capacidad: {lab.capacidad} personas</p>
                        </div>

                        <div style={estilos.botonesTarjeta}>
                          <button
                            style={estilos.botonSecundario}
                            onClick={() => {
                              setLaboratorioSeleccionado(lab.id);
                              setMantenimientos((actuales) => actuales);
                              document
                                .getElementById("historial")
                                ?.scrollIntoView({ behavior: "smooth" });
                            }}
                          >
                            Ver historial
                          </button>
                          <button
                            style={estilos.botonEliminar}
                            onClick={() => cambiarEstado(lab.id, !lab.activo)}
                          >
                            {lab.activo ? "Desactivar" : "Activar"}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })
        )}

        <section id="historial" style={estilos.seccion}>
          <h2 style={estilos.bloque}>Historial de mantenimiento</h2>

          <select
            style={estilos.input}
            value={laboratorioSeleccionado}
            onChange={(e) => setLaboratorioSeleccionado(e.target.value)}
          >
            <option value="">Todos los laboratorios</option>
            {laboratorios.map((lab) => (
              <option key={lab.id} value={lab.id}>
                {lab.ubicacion} - {lab.nombre}
              </option>
            ))}
          </select>

          {mantenimientos
            .filter(
              (m) =>
                !laboratorioSeleccionado ||
                m.laboratorio_id === laboratorioSeleccionado
            )
            .map((m) => {
              const lab = laboratorios.find(
                (l) => l.id === m.laboratorio_id
              );

              return (
                <article key={m.id} style={estilos.historial}>
                  <div>
                    <strong>{lab?.nombre ?? m.laboratorio_id}</strong>
                    <p>{m.tipo} · {m.fecha}</p>
                    <p>{m.descripcion}</p>
                    {m.fecha_proximo && (
                      <p>Próximo mantenimiento: {m.fecha_proximo}</p>
                    )}
                    {m.observaciones && <p>{m.observaciones}</p>}
                    <small>Estado: {m.estado}</small>
                  </div>

                  <select
                    style={estilos.inputEstado}
                    value={m.estado}
                    onChange={(e) =>
                      cambiarEstadoMant(
                        m.id,
                        e.target.value as Mantenimiento["estado"]
                      )
                    }
                  >
                    <option>Pendiente</option>
                    <option>En proceso</option>
                    <option>Finalizado</option>
                  </select>
                </article>
              );
            })}

          {mantenimientos.filter(
            (m) =>
              !laboratorioSeleccionado ||
              m.laboratorio_id === laboratorioSeleccionado
          ).length === 0 && <p>No hay mantenimientos registrados.</p>}
        </section>
      </div>
    </ShellDocente>
  );
}

const estilos: Record<string, React.CSSProperties> = {
  contenedor: {
    maxWidth: 1250,
    margin: "0 auto",
    padding: "28px 22px",
    color: "#172033",
  },
  encabezado: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 16,
    marginBottom: 25,
  },
  titulo: { fontSize: 30, fontWeight: 800, margin: 0 },
  subtitulo: { color: "#64748b", marginTop: 8 },
  botones: { display: "flex", gap: 10, flexWrap: "wrap" },
  botonPrincipal: {
    background: "#14532d",
    color: "white",
    border: 0,
    padding: "12px 18px",
    borderRadius: 9,
    cursor: "pointer",
    fontWeight: 700,
  },
  botonSecundario: {
    background: "#e2e8f0",
    color: "#1e293b",
    border: 0,
    padding: "10px 14px",
    borderRadius: 8,
    cursor: "pointer",
    fontWeight: 600,
  },
  botonEliminar: {
    background: "#fee2e2",
    color: "#991b1b",
    border: 0,
    padding: "10px 14px",
    borderRadius: 8,
    cursor: "pointer",
    fontWeight: 600,
  },
  formulario: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: 14,
    padding: 22,
    marginBottom: 25,
    display: "grid",
    gap: 12,
    maxWidth: 650,
  },
  input: {
    width: "100%",
    padding: 11,
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    background: "white",
    color: "#172033",
    marginBottom: 10,
  },
  inputEstado: {
    padding: 9,
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    background: "white",
  },
  mensaje: {
    background: "#eff6ff",
    color: "#1e40af",
    padding: 14,
    borderRadius: 9,
    marginBottom: 18,
    display: "flex",
    justifyContent: "space-between",
  },
  cerrar: { border: 0, background: "transparent", cursor: "pointer" },
  resumen: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))",
    gap: 15,
    marginBottom: 28,
  },
  tarjeta: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: 20,
    display: "grid",
    gap: 7,
  },
  seccion: { marginBottom: 32 },
  bloque: {
    fontSize: 22,
    fontWeight: 800,
    borderBottom: "2px solid #e2e8f0",
    paddingBottom: 10,
    marginBottom: 17,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))",
    gap: 15,
  },
  laboratorio: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: 13,
    padding: 18,
    display: "grid",
    gap: 15,
  },
  estado: {
    display: "inline-block",
    padding: "5px 10px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 700,
  },
  botonesTarjeta: { display: "flex", gap: 8, flexWrap: "wrap" },
  historial: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
};
