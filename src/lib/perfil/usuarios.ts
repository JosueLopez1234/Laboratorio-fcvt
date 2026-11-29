import { supabase } from "@/lib/servicios/supabase";

export type Rol = "estudiante" | "docente" | "tecnico" | "admin";

export const ROLES: { id: Rol; t: string }[] = [
  { id: "estudiante", t: "Estudiante" },
  { id: "docente", t: "Docente" },
  { id: "tecnico", t: "Técnico" },
  { id: "admin", t: "Administrador" },
];

export const NOMBRE_ROL: Record<Rol, string> = {
  estudiante: "Estudiante", docente: "Docente", tecnico: "Técnico", admin: "Administrador",
};

export type PerfilAdmin = {
  id: string;
  nombre: string;
  correo?: string;
  cedula?: string;
  rol: Rol;
  rolAsignado: boolean;
  creadoEn: string;
};

type Fila = {
  id: string; nombre: string; correo: string | null; cedula: string | null;
  rol: Rol; rol_asignado: boolean; creado_en: string;
};

/* Solo es una sugerencia para el admin; el rol nunca se asigna solo.
   Ajusta los dominios si tu universidad usa otros. */
export function sugerirRol(correo?: string): Rol | null {
  const c = (correo ?? "").trim().toLowerCase();
  if (c.endsWith("@live.uleam.edu.ec")) return "estudiante";
  if (c.endsWith("@uleam.edu.ec")) return "docente";
  return null;
}

export async function cargarPerfiles(): Promise<PerfilAdmin[]> {
  const { data, error } = await supabase
    .from("perfiles")
    .select("id, nombre, correo, cedula, rol, rol_asignado, creado_en")
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Fila[]).map((f) => ({
    id: f.id,
    nombre: f.nombre,
    correo: f.correo ?? undefined,
    cedula: f.cedula ?? undefined,
    rol: f.rol,
    rolAsignado: f.rol_asignado,
    creadoEn: f.creado_en,
  }));
}

export async function cambiarRol(id: string, rol: Rol) {
  const { data, error } = await supabase
    .from("perfiles")
    .update({ rol, rol_asignado: true })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("No se pudo cambiar el rol. ¿Tienes permisos de administrador?");
}