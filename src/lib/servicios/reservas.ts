import { supabase } from "@/lib/servicios/supabase";

/* ---------- Tipos ---------- */
export type EstadoUI = "pendiente" | "aprobado" | "en-curso" | "finalizado" | "rechazado" | "cancelado";
export type TipoReserva = "clase" | "especial" | "examen";

export type ReservaUI = {
  id: string;
  lab: string;
  fecha: string;
  hora: string;
  estudiantes: number;
  solicitante: string;
  estado: EstadoUI;
  motivo?: string;
  tipo: TipoReserva;            // NUEVO
  motivoEspecial?: string;      // NUEVO
};

export type SolicitudTec = {
  id: string;
  docente: string;
  lab: string;
  fecha: string;
  inicio: string;
  fin: string;
  est: number;
  estado: "pendiente" | "aprobado" | "rechazado";
  motivo?: string;
  tipo: TipoReserva;            // NUEVO
  motivoEspecial?: string;      // NUEVO
  rol: string;                  // NUEVO: docente | estudiante
};

type Fila = {
  id: string;
  laboratorio_id: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  estudiantes: number;
  estado: "pendiente" | "aprobada" | "rechazada" | "cancelada" | "finalizada";
  motivo_rechazo: string | null;
  tipo: TipoReserva;                                  // NUEVO
  motivo_especial: string | null;                     // NUEVO
  perfiles: { nombre: string; rol: string } | null;  // rol NUEVO
};

const COLUMNAS =
  "id, laboratorio_id, fecha, hora_inicio, hora_fin, estudiantes, estado, motivo_rechazo, tipo, motivo_especial, perfiles(nombre, rol)";

/* ---------- Utilidades ---------- */
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const fechaLarga = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d} ${MESES[Number(m) - 1]} ${y}`;
};
const hhmm = (t: string) => t.slice(0, 5);
const aHoras = (t: string) => {
  const [h, m] = t.split(":");
  return Number(h) + Number(m) / 60;
};

export function mensajeError(err: unknown): string {
  const msg = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  if (msg.includes("Failed to fetch") || msg.includes("NetworkError") || msg.includes("Load failed"))
  return "Sin conexión. Revisa tu internet e intenta de nuevo.";
  if (msg.includes("prestado a una entidad externa")) return "El laboratorio está prestado a una entidad externa en ese horario.";
  if (msg.includes("ya está prestado")) return "El laboratorio ya está prestado en ese horario.";
  if (msg.includes("reserva aprobada en ese horario")) return "El laboratorio ya tiene una reserva aprobada en ese horario.";
  if (msg.includes("Indica la hora de inicio y fin")) return "Indica la hora de inicio y de fin del préstamo.";
  if (msg.includes("clase en ese horario")) return "El laboratorio tiene clase en ese horario.";
  if (msg.includes("ya está ocupado")) return "El laboratorio ya está ocupado en ese horario (reserva de un docente o clase).";
  if (msg.includes("especial_requiere_motivo")) return "Explica el motivo de la solicitud (mínimo 10 caracteres).";
  if (msg.includes("reservas_sin_cruce")) return "Ya hay una reserva aprobada en ese laboratorio y horario.";
  if (msg.includes("row-level security")) return "Tu cuenta no tiene permiso para esta acción.";
  if (msg.includes("reservas_solo_laborables")) return "Solo se pueden reservar de lunes a viernes.";
  return msg || "Ocurrió un error. Intenta de nuevo.";
}
async function uid() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Debes iniciar sesión.");
  return user.id;
}

/* ---------- Docente / Estudiante ---------- */
export async function crearReserva(d: {
  lab: string; fecha: string; inicio: string; fin: string;
  carrera: string; periodo: string; asignatura: string; estudiantes: number; actividad: string;
  cedula: string;
  firmaUrl?: string;
  tipo?: TipoReserva;          // NUEVO (por defecto "clase")
  motivoEspecial?: string;     // NUEVO
}) {
  const tipo = d.tipo ?? "clase";
  const { error } = await supabase.from("reservas").insert({
    docente_id: await uid(),
    laboratorio_id: d.lab,
    fecha: d.fecha,
    hora_inicio: d.inicio,
    hora_fin: d.fin,
    carrera: d.carrera,
    periodo: d.periodo,
    asignatura: d.asignatura.trim(),
    estudiantes: d.estudiantes,
    actividad: d.actividad.trim() || null,
    cedula: d.cedula.trim(),
    firma_url: d.firmaUrl ?? null,
    tipo,
    motivo_especial: tipo === "especial" ? (d.motivoEspecial ?? "").trim() : null,
  });
  if (error) throw error;
}

export type ReservaHoy = { lab: string; inicio: string; fin: string };

/** Reserva aprobada del docente para hoy (si existe), para prellenar registros. */
export async function cargarReservaAprobadaHoy(): Promise<ReservaHoy | null> {
  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const { data, error } = await supabase
    .from("reservas")
    .select("laboratorio_id, hora_inicio, hora_fin")
    .eq("docente_id", await uid())
    .eq("estado", "aprobada")
    .eq("fecha", hoy)
    .order("hora_inicio", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    lab: String(data.laboratorio_id),
    inicio: hhmm(data.hora_inicio),
    fin: hhmm(data.hora_fin),
  };
}

/** Avisa antes de enviar si el horario choca con una clase fija. Devuelve el mensaje o null. */
export async function choqueConClase(lab: string, fecha: string, inicio: string, fin: string) {
  const dia = ((new Date(`${fecha}T00:00:00`).getDay() + 6) % 7) + 1;
  if (dia > 5) return null;
  const { data, error } = await supabase
    .from("horarios")
    .select("hora_inicio, hora_fin, asignatura")
    .eq("laboratorio_id", lab)
    .eq("dia", dia);
  if (error) throw error;
  const a = aHoras(inicio), b = aHoras(fin);
  const c = (data ?? []).find((h) => a < h.hora_fin && h.hora_inicio < b);
  return c
    ? `El Laboratorio ${lab} tiene clase de ${c.asignatura} de ${c.hora_inicio}:00 a ${c.hora_fin}:00 ese día.`
    : null;
}

export async function cargarMisReservas(): Promise<ReservaUI[]> {
  const { data, error } = await supabase
    .from("reservas")
    .select(COLUMNAS)
    .eq("docente_id", await uid())
    .order("fecha", { ascending: false })
    .order("hora_inicio", { ascending: false });
  if (error) throw error;

  const ahora = new Date();
  return ((data ?? []) as unknown as Fila[]).map((f) => {
    let estado: EstadoUI;
    if (f.estado === "aprobada" || f.estado === "finalizada") {
      const ini = new Date(`${f.fecha}T${f.hora_inicio}`);
      const fin = new Date(`${f.fecha}T${f.hora_fin}`);
      estado = f.estado === "finalizada" || ahora > fin ? "finalizado" : ahora >= ini ? "en-curso" : "aprobado";
    } else {
      estado = f.estado === "rechazada" ? "rechazado" : f.estado === "cancelada" ? "cancelado" : "pendiente";
    }
    return {
      id: f.id,
      lab: `Laboratorio ${f.laboratorio_id}`,
      fecha: fechaLarga(f.fecha),
      hora: `${hhmm(f.hora_inicio)} - ${hhmm(f.hora_fin)}`,
      estudiantes: f.estudiantes,
      solicitante: f.perfiles?.nombre ?? "—",
      estado,
      motivo: f.motivo_rechazo ?? undefined,
      tipo: f.tipo,
      motivoEspecial: f.motivo_especial ?? undefined,
    };
  });
}

export async function cancelarReserva(id: string) {
  const { data, error } = await supabase
    .from("reservas").update({ estado: "cancelada" }).eq("id", id).eq("estado", "pendiente").select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("No se pudo cancelar. Puede que ya haya sido respondida.");
}

/* ---------- Técnico ---------- */
export async function cargarSolicitudes(): Promise<SolicitudTec[]> {
  const { data, error } = await supabase
    .from("reservas")
    .select(COLUMNAS)
    .in("estado", ["pendiente", "aprobada", "rechazada"])
    .order("fecha")
    .order("hora_inicio");
  if (error) throw error;
  return ((data ?? []) as unknown as Fila[]).map((f) => ({
    id: f.id,
    docente: f.perfiles?.nombre ?? "—",
    lab: f.laboratorio_id,
    fecha: f.fecha,
    inicio: hhmm(f.hora_inicio),
    fin: hhmm(f.hora_fin),
    est: f.estudiantes,
    estado: f.estado === "aprobada" ? "aprobado" : f.estado === "rechazada" ? "rechazado" : "pendiente",
    motivo: f.motivo_rechazo ?? undefined,
    tipo: f.tipo,
    motivoEspecial: f.motivo_especial ?? undefined,
    rol: f.perfiles?.rol ?? "docente",
  }));
}

export async function responderReserva(id: string, estado: "aprobada" | "rechazada", motivo?: string) {
  const { data, error } = await supabase
    .from("reservas")
    .update({ estado, motivo_rechazo: estado === "rechazada" ? motivo || null : null })
    .eq("id", id)
    .eq("estado", "pendiente")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("La solicitud ya fue respondida o ya no está pendiente.");
}

/* ---------- Ocupación ---------- */
export type OcupacionHoy = { lab: string; ini: number; fin: number; docente: string; asignatura: string };

export async function cargarReservasHoy(): Promise<OcupacionHoy[]> {
  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const { data, error } = await supabase
    .from("reservas")
    .select("laboratorio_id, hora_inicio, hora_fin, asignatura, perfiles(nombre)")
    .eq("estado", "aprobada")
    .eq("fecha", hoy);
  if (error) throw error;
  return ((data ?? []) as unknown as {
    laboratorio_id: string; hora_inicio: string; hora_fin: string;
    asignatura: string; perfiles: { nombre: string } | null;
  }[]).map((f) => ({
    lab: f.laboratorio_id,
    ini: aHoras(f.hora_inicio),
    fin: aHoras(f.hora_fin),
    docente: f.perfiles?.nombre ?? "—",
    asignatura: f.asignatura,
  }));
}

export type OcupacionDia = { lab: string; ini: number; fin: number };

export async function cargarOcupacionFecha(fecha: string): Promise<OcupacionDia[]> {
  const [reservas, prestamos] = await Promise.all([
    supabase.rpc("ocupacion_fecha", { p_fecha: fecha }),
    supabase.rpc("prestamos_fecha", { p_fecha: fecha }),
  ]);
  if (reservas.error) throw reservas.error;
  if (prestamos.error) throw prestamos.error;
  const filas = [
    ...((reservas.data ?? []) as { laboratorio_id: string; hora_inicio: string; hora_fin: string }[]),
    ...((prestamos.data ?? []) as { laboratorio_id: string; hora_inicio: string; hora_fin: string }[]),
  ];
  return filas.map((r) => ({
    lab: r.laboratorio_id,
    ini: aHoras(r.hora_inicio),
    fin: aHoras(r.hora_fin),
  }));
}