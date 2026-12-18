
import { supabase } from "@/lib/supabase";

export type Laboratorio = {
  id: string;
  nombre: string;
  ubicacion: string;
  capacidad: number;
  activo: boolean;
};

export type Mantenimiento = {
  id: string;
  laboratorio_id: string;
  tecnico_id: string;
  tipo: "Preventivo" | "Correctivo";
  descripcion: string;
  fecha: string;
  fecha_proximo: string | null;
  estado: "Pendiente" | "En proceso" | "Finalizado";
  observaciones: string | null;
  creado_en: string;
};

export async function listarLaboratorios() {
  const { data, error } = await supabase
    .from("laboratorios")
    .select("id,nombre,ubicacion,capacidad,activo")
    .order("ubicacion")
    .order("nombre");

  if (error) throw error;
  return (data ?? []) as Laboratorio[];
}

export async function crearLaboratorio(laboratorio: {
  id: string;
  nombre: string;
  ubicacion: string;
  capacidad: number;
}) {
  const { error } = await supabase.from("laboratorios").insert({
    ...laboratorio,
    activo: true,
  });

  if (error) throw error;
}

export async function cambiarEstadoLaboratorio(
  id: string,
  activo: boolean
) {
  const { error } = await supabase
    .from("laboratorios")
    .update({ activo })
    .eq("id", id);

  if (error) throw error;
}

export async function listarMantenimientos(laboratorioId?: string) {
  let consulta = supabase
    .from("mantenimientos_laboratorios")
    .select("*")
    .order("fecha", { ascending: false });

  if (laboratorioId) {
    consulta = consulta.eq("laboratorio_id", laboratorioId);
  }

  const { data, error } = await consulta;

  if (error) throw error;
  return (data ?? []) as Mantenimiento[];
}

export async function crearMantenimiento(datos: {
  laboratorio_id: string;
  tipo: "Preventivo" | "Correctivo";
  descripcion: string;
  fecha: string;
  fecha_proximo?: string;
  observaciones?: string;
}) {
  const { data: usuarioData, error: usuarioError } =
    await supabase.auth.getUser();

  if (usuarioError) throw usuarioError;
  if (!usuarioData.user) throw new Error("Debes iniciar sesión.");

  const { error } = await supabase
    .from("mantenimientos_laboratorios")
    .insert({
      ...datos,
      tecnico_id: usuarioData.user.id,
      fecha_proximo: datos.fecha_proximo || null,
      observaciones: datos.observaciones || null,
      estado: "Pendiente",
    });

  if (error) throw error;
}

export async function actualizarEstadoMantenimiento(
  id: string,
  estado: Mantenimiento["estado"]
) {
  const { error } = await supabase
    .from("mantenimientos_laboratorios")
    .update({ estado })
    .eq("id", id);

  if (error) throw error;
}
