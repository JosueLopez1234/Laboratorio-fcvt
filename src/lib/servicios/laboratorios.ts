import { supabase } from "@/lib/servicios/supabase";

export type Laboratorio = {
  id: string;
  capacidad: number;
  activo: boolean;
  nombre?: string;
  ubicacion?: string;
};

type Fila = {
  id: string;
  capacidad: number;
  activo: boolean;
  nombre: string | null;
  ubicacion: string | null;
};

const COLS = "id, capacidad, activo, nombre, ubicacion";

const aLab = (f: Fila): Laboratorio => ({
  id: f.id,
  capacidad: f.capacidad,
  activo: f.activo,
  nombre: f.nombre ?? undefined,
  ubicacion: f.ubicacion ?? undefined,
});

export async function cargarLaboratorios(soloActivos = false): Promise<Laboratorio[]> {
  let q = supabase.from("laboratorios").select(COLS).order("id");
  if (soloActivos) q = q.eq("activo", true);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as Fila[]).map(aLab);
}

export async function crearLaboratorio(d: {
  id: string;
  capacidad: number;
  nombre?: string;
  ubicacion?: string;
}): Promise<void> {
  const { error } = await supabase.from("laboratorios").insert({
    id: d.id.trim(),
    capacidad: d.capacidad,
    nombre: d.nombre?.trim() || null,
    ubicacion: d.ubicacion?.trim() || null,
    activo: true,
  });
  if (error) throw error;
}

export async function actualizarLaboratorio(
  id: string,
  d: { capacidad: number; nombre?: string; ubicacion?: string; activo?: boolean },
): Promise<void> {
  const payload: Record<string, unknown> = {
    capacidad: d.capacidad,
    nombre: d.nombre?.trim() || null,
    ubicacion: d.ubicacion?.trim() || null,
  };
  if (typeof d.activo === "boolean") payload.activo = d.activo;
  const { error } = await supabase.from("laboratorios").update(payload).eq("id", id);
  if (error) throw error;
}

export async function desactivarLaboratorio(id: string): Promise<void> {
  const { error } = await supabase.from("laboratorios").update({ activo: false }).eq("id", id);
  if (error) throw error;
}
