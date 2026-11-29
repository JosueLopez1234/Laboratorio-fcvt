"use client";

import { useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/servicios/supabase";

export type Rol = "Docente" | "Estudiante" | "Técnico";

export type Notif = {
  id: string;
  titulo: string;
  mensaje: string;
  fecha: string; // ISO
  leida: boolean;
  href?: string;
  etiquetaHref?: string;
};

type Fila = {
  id: string; titulo: string; mensaje: string; href: string | null;
  etiqueta_href: string | null; leida: boolean; creado_en: string;
};

type Estado = { rol: Rol; items: Notif[] };

const COLUMNAS = "id, titulo, mensaje, href, etiqueta_href, leida, creado_en";
const MAX = 50;
const CADA_MS = 30000;
const INICIAL: Estado = { rol: "Docente", items: [] };

const aNotif = (f: Fila): Notif => ({
  id: f.id,
  titulo: f.titulo,
  mensaje: f.mensaje,
  fecha: f.creado_en,
  leida: f.leida,
  href: f.href ?? undefined,
  etiquetaHref: f.etiqueta_href ?? undefined,
});

const aRol = (r?: string): Rol =>
  r === "estudiante" ? "Estudiante" : r === "tecnico" || r === "admin" ? "Técnico" : "Docente";

const esLocal = (id: string) => id.startsWith("local-");

/* ---------- Almacén compartido ---------- */
let estado: Estado = INICIAL;
const oyentes = new Set<() => void>();
const poner = (p: Partial<Estado>) => {
  estado = { ...estado, ...p };
  oyentes.forEach((f) => f());
};

let canal: RealtimeChannel | null = null;
let uidActual = "";
let conectando = false;
let escuchandoAuth = false;
let temporizador: ReturnType<typeof setInterval> | null = null;

/* Trae la lista desde la base y la mezcla con las alertas locales de prueba */
async function refrescarLista() {
  if (!uidActual) return;
  const { data, error } = await supabase
    .from("notificaciones")
    .select(COLUMNAS)
    .order("creado_en", { ascending: false })
    .limit(MAX);
  if (error || !data) return;
  const locales = estado.items.filter((n) => esLocal(n.id));
  poner({ items: [...locales, ...(data as Fila[]).map(aNotif)] });
}

async function conectar() {
  if (conectando) return;
  conectando = true;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Mismo usuario y ya conectado: solo se actualiza la lista
    if (canal && uidActual === user.id) {
      await refrescarLista();
      return;
    }

    if (canal) {
      await supabase.removeChannel(canal);
      canal = null;
    }
    uidActual = user.id;

    const { data: perfil } = await supabase
      .from("perfiles").select("rol").eq("id", user.id).single();
    poner({ rol: aRol(perfil?.rol) });
    await refrescarLista();

    canal = supabase
      .channel(`notificaciones-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notificaciones", filter: `usuario_id=eq.${user.id}` },
        (p) => {
          const nueva = aNotif(p.new as Fila);
          if (estado.items.some((n) => n.id === nueva.id)) return;
          poner({ items: [nueva, ...estado.items].slice(0, MAX + 10) });
        },
      )
      .subscribe();
  } finally {
    conectando = false;
  }
}

async function limpiar() {
  if (canal) {
    await supabase.removeChannel(canal);
    canal = null;
  }
  uidActual = "";
  poner({ ...INICIAL });
}

const alVolver = () => {
  if (document.visibilityState === "visible") void conectar();
};

function asegurar() {
  if (!escuchandoAuth) {
    escuchandoAuth = true;
    supabase.auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_OUT") void limpiar();
      else if (evento === "SIGNED_IN") setTimeout(() => void conectar(), 0);
    });
  }
  void conectar();
}

function iniciarRefresco() {
  if (temporizador) return;
  temporizador = setInterval(() => void conectar(), CADA_MS);
  document.addEventListener("visibilitychange", alVolver);
  window.addEventListener("focus", alVolver);
}

function detenerRefresco() {
  if (temporizador) clearInterval(temporizador);
  temporizador = null;
  document.removeEventListener("visibilitychange", alVolver);
  window.removeEventListener("focus", alVolver);
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  asegurar();
  iniciarRefresco();
  return () => {
    oyentes.delete(f);
    if (oyentes.size === 0) detenerRefresco();
  };
};

/* ---------- Acciones ---------- */
async function marcarLeida(id: string) {
  poner({ items: estado.items.map((n) => (n.id === id ? { ...n, leida: true } : n)) });
  if (!esLocal(id)) await supabase.from("notificaciones").update({ leida: true }).eq("id", id);
}

async function marcarTodas() {
  poner({ items: estado.items.map((n) => ({ ...n, leida: true })) });
  await supabase.from("notificaciones").update({ leida: true }).eq("leida", false);
}

/* Solo para la "alerta de prueba": se agrega en pantalla, no en la base de datos. */
function agregar(n: Omit<Notif, "id" | "leida" | "fecha">) {
  poner({
    items: [
      { ...n, id: `local-${Date.now()}`, fecha: new Date().toISOString(), leida: false },
      ...estado.items,
    ],
  });
}

export const leerRol = (): Rol => estado.rol;

/* Hook: lista de avisos del usuario que inició sesión + acciones, en tiempo real. */
export function useNotificaciones() {
  const { rol, items } = useSyncExternalStore(suscribir, () => estado, () => INICIAL);
  const noLeidas = items.filter((n) => !n.leida).length;
  return { rol, items, noLeidas, marcarLeida, marcarTodas, agregar };
}