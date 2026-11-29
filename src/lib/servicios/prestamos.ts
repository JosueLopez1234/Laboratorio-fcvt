import { supabase } from "@/lib/servicios/supabase";

export type EstadoPrestamo = "prestado" | "devuelto" | "cancelado";

export type Prestamo = {
  id: string;
  solicitante: string;
  institucion: string;
  contacto?: string;
  correo?: string;
  solicitanteId?: string; // si el correo pertenece a un usuario de la app
  tipo: "laboratorio" | "equipos";
  lab?: string;
  detalle?: string;
  bienesCodigos: string[]; // códigos patrimoniales del inventario
  fecha: string;
  inicio?: string;
  fin?: string;
  motivo?: string;
  estado: EstadoPrestamo;
  obsDevolucion?: string;
};

type Fila = {
  id: string; solicitante: string; institucion: string; contacto: string | null;
  correo: string | null; solicitante_id: string | null;
  tipo: "laboratorio" | "equipos"; laboratorio_id: string | null; detalle: string | null;
  bienes_codigos: string[] | null;
  fecha: string; hora_inicio: string | null; hora_fin: string | null; motivo: string | null;
  estado: EstadoPrestamo; obs_devolucion: string | null;
};

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : undefined);

/* Misma regla que el check de la base de datos */
export const CORREO_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/* Códigos: sin espacios sobrantes, en mayúsculas y sin repetir */
export const normalizarCodigos = (codigos: string[]) =>
  [...new Set(codigos.map((c) => c.trim().toUpperCase()).filter(Boolean))];

export type PerfilBasico = { id: string; nombre: string; rol: string };

/* Busca si el correo pertenece a un usuario registrado (el técnico puede leer perfiles por RLS) */
export async function buscarPerfilPorCorreo(correo: string): Promise<PerfilBasico | null> {
  const c = correo.trim().toLowerCase();
  if (!CORREO_OK.test(c)) return null;
  const { data, error } = await supabase
    .from("perfiles")
    .select("id, nombre, rol")
    .eq("correo", c)
    .limit(1);
  if (error) throw error;
  return (data?.[0] as PerfilBasico | undefined) ?? null;
}

export type BienBasico = { codigo: string; detalle: string; marca: string };

/* Comprueba un código contra el inventario, para mostrar qué bien es al agregar el chip */
export async function buscarBienPorCodigo(codigo: string): Promise<BienBasico | null> {
  const c = codigo.trim();
  if (!c) return null;
  const { data, error } = await supabase
    .from("bienes_inventario")
    .select("codigo, detalle, marca")
    .eq("codigo", c)
    .limit(1);
  if (error) throw error;
  const f = data?.[0];
  return f ? { codigo: f.codigo ?? c, detalle: f.detalle ?? "", marca: f.marca ?? "" } : null;
}

export async function cargarPrestamos(): Promise<Prestamo[]> {
  const { data, error } = await supabase
    .from("prestamos")
    .select("*")
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Fila[]).map((f) => ({
    id: f.id,
    solicitante: f.solicitante,
    institucion: f.institucion,
    contacto: f.contacto ?? undefined,
    correo: f.correo ?? undefined,
    solicitanteId: f.solicitante_id ?? undefined,
    tipo: f.tipo,
    lab: f.laboratorio_id ?? undefined,
    detalle: f.detalle ?? undefined,
    bienesCodigos: f.bienes_codigos ?? [],
    fecha: f.fecha,
    inicio: hhmm(f.hora_inicio),
    fin: hhmm(f.hora_fin),
    motivo: f.motivo ?? undefined,
    estado: f.estado,
    obsDevolucion: f.obs_devolucion ?? undefined,
  }));
}

export async function crearPrestamo(d: {
  solicitante: string; institucion: string; contacto: string; correo: string;
  tipo: "laboratorio" | "equipos"; lab: string; detalle: string;
  bienesCodigos: string[];
  fecha: string; inicio: string; fin: string; motivo: string;
}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Debes iniciar sesión.");

  // El vínculo se calcula aquí y no en el formulario, para no fiarse de lo que envía la pantalla
  const correo = d.correo.trim().toLowerCase();
  const perfil = correo ? await buscarPerfilPorCorreo(correo).catch(() => null) : null;

  const { error } = await supabase.from("prestamos").insert({
    registrado_por: user.id,
    solicitante: d.solicitante.trim(),
    institucion: d.institucion.trim(),
    contacto: d.contacto.trim() || null,
    correo: correo || null,
    solicitante_id: perfil?.id ?? null,
    tipo: d.tipo,
    laboratorio_id: d.tipo === "laboratorio" ? d.lab : null,
    detalle: d.detalle.trim() || null,
    bienes_codigos: d.tipo === "equipos" ? normalizarCodigos(d.bienesCodigos) : [],
    fecha: d.fecha,
    hora_inicio: d.inicio || null,
    hora_fin: d.fin || null,
    motivo: d.motivo.trim() || null,
  });
  if (error) throw error;
}

export async function cerrarPrestamo(id: string, estado: "devuelto" | "cancelado", obs: string) {
  const { data, error } = await supabase
    .from("prestamos")
    .update({
      estado,
      obs_devolucion: obs.trim() || null,
      devuelto_en: estado === "devuelto" ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .eq("estado", "prestado")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("No se pudo actualizar el préstamo.");
}