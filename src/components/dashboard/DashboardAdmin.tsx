"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, ShieldCheck, Clock, CheckCircle2, Building2 } from "lucide-react";
import ShellDocente, { MENU_ADMIN } from "@/components/docente/ShellDocente";
import { cargarPerfiles } from "@/lib/perfil/usuarios";
import { mensajeError } from "@/lib/servicios/reservas";

export default function DashboardAdmin() {
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);
  const [pendientes, setPendientes] = useState(0);

  useEffect(() => {
    cargarPerfiles()
      .then((perfiles) => {
        setTotal(perfiles.length);
        setPendientes(perfiles.filter((p) => !p.rolAsignado).length);
      })
      .catch((e) => setError(mensajeError(e)))
      .finally(() => setCargando(false));
  }, []);

  const asignados = Math.max(total - pendientes, 0);
  const resumen = [
    { t: "Por asignar", n: pendientes, icono: <Clock size={20} /> },
    { t: "Con rol asignado", n: asignados, icono: <CheckCircle2 size={20} /> },
    { t: "Usuarios totales", n: total, icono: <Users size={20} /> },
  ];

  return (
    <ShellDocente menu={MENU_ADMIN}>
      <h1 className="dd-title">Panel de administración</h1>
      <p className="dd-subtitle">
        Gestiona usuarios y roles del sistema. Esta sección es exclusiva para administradores.
      </p>

      {error && <p className="ss-error" role="alert">{error}</p>}

      <section className="tt-stats" aria-label="Resumen de usuarios">
        <div className="tt-stat tt-stat--main">
          <span className="tt-stat__icon"><ShieldCheck size={20} /></span>
          <div>
            <p className="tt-stat__n">{cargando ? "..." : pendientes}</p>
            <p className="tt-stat__t">Pendientes por revisar</p>
          </div>
        </div>
        {resumen.map((r) => (
          <div key={r.t} className="tt-stat">
            <span className="tt-stat__icon">{r.icono}</span>
            <div>
              <p className="tt-stat__n">{cargando ? "..." : r.n}</p>
              <p className="tt-stat__t">{r.t}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="dd-services">
        <h2 className="dd-section-title">Servicios de administración</h2>
        <p className="dd-section-sub">¿Qué necesitas hacer?</p>
        <div className="dd-services__grid">
          {MENU_ADMIN.map(({ href, t, i: Icon }) => (
            <Link key={href} href={href} className="dd-service">
              <span className="dd-service__icon"><Icon size={20} /></span>{t}
            </Link>
          ))}
        </div>
      </section>

      <section className="dd-reservas">
        <div className="dd-reservas__head">
          <h2 className="dd-section-title">Acceso rápido</h2>
        </div>
        <div className="dd-list">
          <article className="dd-card" data-estado="pendiente">
            <div className="dd-card__top">
              <span className="dd-card__avatar"><Users size={20} /></span>
              <div className="dd-card__info">
                <h3 className="dd-card__name">Usuarios y roles</h3>
                <p className="dd-card__place">
                  Revisa cuentas nuevas, confirma su rol y corrige asignaciones cuando sea necesario.
                </p>
              </div>
            </div>
            <div className="dd-card__actions">
              <Link href="/admin/usuarios" className="dd-btn dd-btn--primary">
                <Users /> Abrir usuarios
              </Link>
            </div>
          </article>

          <article className="dd-card">
            <div className="dd-card__top">
              <span className="dd-card__avatar"><Building2 size={20} /></span>
              <div className="dd-card__info">
                <h3 className="dd-card__name">Laboratorios</h3>
                <p className="dd-card__place">
                  Crea, edita o desactiva laboratorios y define su capacidad real.
                </p>
              </div>
            </div>
            <div className="dd-card__actions">
              <Link href="/admin/laboratorios" className="dd-btn dd-btn--primary">
                <Building2 /> Abrir laboratorios
              </Link>
            </div>
          </article>
        </div>
      </section>
    </ShellDocente>
  );
}
