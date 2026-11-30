"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/perfil/auth";

/* Deja pasar solo a los roles indicados; a los demás los manda al inicio. */
export default function RutaRol({
  roles, children,
}: { roles: string[]; children: React.ReactNode }) {
  const router = useRouter();
  const { perfil } = useAuth();
  const clave = roles.join(",");

  const permitido = !!perfil && clave.split(",").includes(perfil.rol);

  useEffect(() => {
    if (perfil && !clave.split(",").includes(perfil.rol)) router.replace("/");
  }, [perfil, clave, router]);

  if (!permitido) {
    return <p className="dd-section-sub" style={{ padding: 24 }}>Comprobando permisos…</p>;
  }
  return <>{children}</>;
}