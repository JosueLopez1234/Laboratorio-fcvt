"use client";

import { useEffect, useState } from "react";
import { Monitor, Package, Check, X, Clock, Plus, ClipboardCheck, Barcode } from "lucide-react";
import ShellDocente, { MENU_TECNICO } from "@/components/docente/ShellDocente";
import { cargarLaboratorios } from "@/lib/servicios/laboratorios";
import { cargarHorarios, type Bloque } from "@/lib/types/horarios";
import { mensajeError, fechaLarga, cargarOcupacionFecha, type OcupacionDia } from "@/lib/servicios/reservas";
import {
  cargarPrestamos, crearPrestamo, cerrarPrestamo, buscarPerfilPorCorreo,
  buscarBienPorCodigo, normalizarCodigos, CORREO_OK,
  type Prestamo, type EstadoPrestamo, type PerfilBasico, type BienBasico,
} from "@/lib/servicios/prestamos";
import { useConexion, mensajeSinRed } from "@/lib/servicios/conexion";

type Filtro = "todos" | EstadoPrestamo;
const FILTROS: { id: Filtro; t: string }[] = [
  { id: "todos", t: "Todos" },
  { id: "prestado", t: "Prestados" },
  { id: "devuelto", t: "Devueltos" },
  { id: "cancelado", t: "Cancelados" },
];

const CSS_ESTADO: Record<EstadoPrestamo, string> = {
  prestado: "pendiente", devuelto: "aprobado", cancelado: "finalizado",
};
const BADGE: Record<EstadoPrestamo, { t: string; i: React.ReactNode }> = {
  prestado: { t: "Prestado", i: <Clock size={12} /> },
  devuelto: { t: "Devuelto", i: <Check size={12} /> },
  cancelado: { t: "Cancelado", i: <X size={12} /> },
};

const NOMBRE_ROL: Record<string, string> = {
  estudiante: "Estudiante", docente: "Docente", tecnico: "TÃ©cnico", admin: "Administrador",
};

const MSG_FINDE = "La ULEAM no atiende sÃ¡bados ni domingos. Elige un dÃ­a de lunes a viernes.";

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const aH = (t: string) => {
  const [h, m] = t.split(":");
  return Number(h) + Number(m) / 60;
};
const esFinDeSemana = (iso: string) => {
  if (!iso) return false;
  const d = new Date(`${iso}T00:00:00`).getDay();
  return d === 0 || d === 6;
};

type Datos = {
  solicitante: string; institucion: string; contacto: string; correo: string;
  tipo: "laboratorio" | "equipos"; lab: string; detalle: string;
  fecha: string; inicio: string; fin: string; motivo: string;
};
type Errores = Partial<Record<keyof Datos, string>>;

const inicial = (): Datos => ({
  solicitante: "", institucion: "", contacto: "", correo: "", tipo: "laboratorio", lab: "",
  detalle: "", fecha: hoyISO(), inicio: "", fin: "", motivo: "",
});

function Grupo({
  id, label, error, children,
}: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="ss-group">
      <label htmlFor={id} className="ss-label">{label}</label>
      {children}
      {error && <p id={`${id}-err`} className="ss-error" role="alert">{error}</p>}
    </div>
  );
}

function validar(d: Datos): Errores {
  const e: Errores = {};
  if (!d.solicitante.trim()) e.solicitante = "Escribe el nombre de quien recibe.";
  if (!d.institucion.trim()) e.institucion = "Indica la instituciÃ³n o entidad.";
  if (d.correo.trim() && !CORREO_OK.test(d.correo.trim())) e.correo = "Escribe un correo vÃ¡lido.";
  if (!d.fecha) e.fecha = "Indica la fecha.";
  else if (d.fecha < hoyISO()) e.fecha = "La fecha no puede ser anterior a hoy.";
  else if (d.tipo === "laboratorio" && esFinDeSemana(d.fecha)) e.fecha = MSG_FINDE;
  if (d.tipo === "laboratorio") {
    if (!d.inicio) e.inicio = "Indica la hora de inicio.";
    if (!d.fin) e.fin = "Indica la hora de fin.";
    else if (d.inicio && d.fin <= d.inicio) e.fin = "La hora de fin debe ser posterior a la de inicio.";
    if (!d.lab) e.lab = "Elige el laboratorio.";
  } else {
    if (!d.detalle.trim()) e.detalle = "Describe quÃ© equipos se prestan.";
    if (d.inicio && d.fin && d.fin <= d.inicio) e.fin = "La hora de fin debe ser posterior a la de inicio.";
  }
  return e;
}

export default function Prestamos() {
  const { estado: conexion } = useConexion();
  const sinRed = conexion !== "ok";

  const [items, setItems] = useState<Prestamo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [formAbierto, setFormAbierto] = useState(false);
  const [datos, setDatos] = useState<Datos>(inicial);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [cerrando, setCerrando] = useState<string | null>(null);
  const [obs, setObs] = useState("");
  const [horarios, setHorarios] = useState<Record<string, Bloque[][]>>({});
  const [ocupados, setOcupados] = useState<OcupacionDia[]>([]);
  const [labs, setLabs] = useState<string[]>([]);
  const [errorOcupacion, setErrorOcupacion] = useState("");
  const [vinculo, setVinculo] = useState<PerfilBasico | null>(null);
  const [codigos, setCodigos] = useState<string[]>([]);
  const [codigoTxt, setCodigoTxt] = useState("");
  const [infoBienes, setInfoBienes] = useState<Record<string, BienBasico | null>>({});

  const recargar = () =>
    cargarPrestamos().then(setItems).catch((e) => setError(mensajeError(e)));

  useEffect(() => {
    cargarPrestamos()
      .then(setItems)
      .catch((e) => setError(mensajeError(e)))
      .finally(() => setCargando(false));
    cargarHorarios().then(setHorarios).catch(() => {});
    cargarLaboratorios(true).then((d) => setLabs(d.map((x) => x.id))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!formAbierto || !datos.fecha || esFinDeSemana(datos.fecha)) {
      setOcupados([]);
      setErrorOcupacion("");
      return;
    }
    setErrorOcupacion("");
    cargarOcupacionFecha(datos.fecha)
      .then((data) => {
        setOcupados(data);
        setErrorOcupacion("");
      })
      .catch((err) => {
        setOcupados([]);
        setErrorOcupacion(mensajeError(err));
      });
  }, [datos.fecha, formAbierto, items]);

  // Si el correo escrito pertenece a un usuario de la app, se muestra el vÃ­nculo
  useEffect(() => {
    const c = datos.correo.trim().toLowerCase();
    if (!CORREO_OK.test(c)) {
      setVinculo(null);
      return;
    }
    let vigente = true;
    const t = setTimeout(() => {
      buscarPerfilPorCorreo(c)
        .then((p) => {
          if (!vigente) return;
          setVinculo(p);
          // si "QuiÃ©n recibe" estÃ¡ vacÃ­o, se completa con el nombre del usuario
          if (p && p.nombre) setDatos((d) => (d.solicitante.trim() ? d : { ...d, solicitante: p.nombre }));
        })
        .catch(() => { if (vigente) setVinculo(null); });
    }, 400);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [datos.correo]);

  const finde = esFinDeSemana(datos.fecha);
  const hayRango = !!(datos.inicio && datos.fin && datos.fin > datos.inicio);

  const estadoLab = (l: string): "ocupado" | "libre" | null => {
    if (!datos.fecha || finde || !hayRango) return null;
    const a = aH(datos.inicio), b = aH(datos.fin);
    const dia = (new Date(`${datos.fecha}T00:00:00`).getDay() + 6) % 7;
    const clase = dia <= 4 && (horarios[l]?.[dia] ?? []).some(([i, f]) => a < f && i < b);
    if (clase) return "ocupado";
    if (errorOcupacion) return null;
    const otro = ocupados.some((r) => r.lab === l && a < r.fin && r.ini < b);
    return otro ? "ocupado" : "libre";
  };

  // si el laboratorio elegido pasa a estar ocupado, se deselecciona
  useEffect(() => {
    if (datos.lab && estadoLab(datos.lab) === "ocupado") setDatos((d) => ({ ...d, lab: "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.fecha, datos.inicio, datos.fin, horarios, ocupados]);

  const set = (k: keyof Datos) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setDatos((d) => ({ ...d, [k]: e.target.value }));
      setErrores((er) => ({ ...er, [k]: undefined }));
    };

  const attrs = (k: keyof Datos) => ({
    id: k,
    "aria-invalid": errores[k] ? true : undefined,
    "aria-describedby": errores[k] ? `${k}-err` : undefined,
  });

  const limpiarCodigos = () => {
    setCodigos([]);
    setCodigoTxt("");
    setInfoBienes({});
  };

  const agregarCodigo = async (crudo: string) => {
    const nuevos = normalizarCodigos(crudo.split(/[,\n;]+/)).filter((c) => !codigos.includes(c));
    if (!nuevos.length) { setCodigoTxt(""); return; }
    setCodigos((cs) => [...cs, ...nuevos]);
    setCodigoTxt("");
    for (const c of nuevos) {
      const bien = await buscarBienPorCodigo(c).catch(() => null);
      setInfoBienes((m) => ({ ...m, [c]: bien }));
    }
  };
  const quitarCodigo = (c: string) => setCodigos((cs) => cs.filter((x) => x !== c));

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    if (sinRed) {
      setError(mensajeSinRed(conexion));
      return;
    }
    const er = validar(datos);
    if (datos.tipo === "laboratorio" && datos.lab && estadoLab(datos.lab) === "ocupado")
      er.lab = `El Laboratorio ${datos.lab} estÃ¡ ocupado en ese horario.`;
    if (datos.tipo === "laboratorio" && datos.fecha && !esFinDeSemana(datos.fecha) && errorOcupacion)
      er.lab = "No se pudo verificar la ocupaciÃ³n de los laboratorios. Intenta de nuevo.";
    setErrores(er);
    if (Object.keys(er).length) return;
    setGuardando(true);
    setError("");
    try {
      await crearPrestamo({ ...datos, bienesCodigos: codigos });
      setDatos(inicial());
      limpiarCodigos();
      setVinculo(null);
      setFormAbierto(false);
      await recargar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  };

  const cerrar = async (id: string, estado: "devuelto" | "cancelado") => {
    setError("");
    if (sinRed) {
      setError(mensajeSinRed(conexion));
      return;
    }
    try {
      await cerrarPrestamo(id, estado, obs);
      setCerrando(null);
      setObs("");
      await recargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  const contar = (f: Filtro) => (f === "todos" ? items.length : items.filter((i) => i.estado === f).length);
  const visibles = items.filter((i) => filtro === "todos" || i.estado === filtro);

  const estiloSinRed = sinRed ? { opacity: 0.5, cursor: "not-allowed" } as const : undefined;

  return (
    <ShellDocente menu={MENU_TECNICO}>
      <h1 className="dd-title">PrÃ©stamos externos</h1>
      <p className="dd-subtitle">Registra los laboratorios y equipos que se prestan a personas o instituciones externas.</p>

      <section className="dd-reservas">
        <div className="dd-reservas__head">
          <h2 className="dd-section-title">PrÃ©stamos</h2>
          <button type="button" className="ss-btn ss-btn--primary" onClick={() => setFormAbierto((v) => !v)}>
            <Plus size={16} /> {formAbierto ? "Cerrar formulario" : "Nuevo prÃ©stamo"}
          </button>
        </div>

        {formAbierto && (
          <form className="ss-card" onSubmit={guardar} noValidate>
            <h3 className="ss-legend">Datos del prÃ©stamo</h3>

            <div className="ss-row">
              <Grupo id="solicitante" label="QuiÃ©n recibe" error={errores.solicitante}>
                <input className="input" {...attrs("solicitante")} value={datos.solicitante}
                  onChange={set("solicitante")} placeholder="Nombres y apellidos" />
              </Grupo>
              <Grupo id="institucion" label="InstituciÃ³n / entidad" error={errores.institucion}>
                <input className="input" {...attrs("institucion")} value={datos.institucion}
                  onChange={set("institucion")} placeholder="Ej: Colegio Eloy Alfaro" />
              </Grupo>
            </div>

            <div className="ss-row">
              <Grupo id="correo" label="Correo (opcional)" error={errores.correo}>
                <input className="input" type="email" inputMode="email" autoComplete="off"
                  {...attrs("correo")} value={datos.correo} onChange={set("correo")}
                  placeholder="nombre@correo.com" />
                {vinculo && (
                  <p className="dd-section-sub" style={{ marginTop: 6, color: "var(--dd-ok-fg)" }} role="status">
                    Cuenta vinculada: {vinculo.nombre || "usuario"} ({NOMBRE_ROL[vinculo.rol] ?? vinculo.rol}).
                    RecibirÃ¡ avisos de este prÃ©stamo.
                  </p>
                )}
                {!vinculo && CORREO_OK.test(datos.correo.trim()) && (
                  <p className="dd-section-sub" style={{ marginTop: 6 }}>
                    Ese correo no tiene cuenta en la app. Se guardarÃ¡ solo como dato de contacto.
                  </p>
                )}
              </Grupo>
              <Grupo id="contacto" label="TelÃ©fono / otro contacto (opcional)">
                <input className="input" id="contacto" value={datos.contacto}
                  onChange={set("contacto")} placeholder="Ej: 0991234567" />
              </Grupo>
            </div>

            <div className="ss-group" role="radiogroup" aria-labelledby="tipo-label">
              <span id="tipo-label" className="ss-label">Â¿QuÃ© se presta?</span>
              <div className="ss-labs">
                {([
                  ["laboratorio", "Un laboratorio", "Uso del espacio", <Monitor key="a" size={18} />],
                  ["equipos", "Equipos", "Cables, proyector, PCsâ€¦", <Package key="b" size={18} />],
                ] as const).map(([v, nombre, meta, icono]) => (
                  <button
                    key={v} type="button" role="radio" aria-checked={datos.tipo === v}
                    className={`ss-lab ${datos.tipo === v ? "is-selected" : ""}`}
                    onClick={() => { setDatos((d) => ({ ...d, tipo: v })); setErrores({}); }}
                  >
                    <span className="ss-lab__icon">{icono}</span>
                    <span className="ss-lab__name">{nombre}</span>
                    <span className="ss-lab__meta">{meta}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="ss-row">
              <Grupo id="fecha" label={datos.tipo === "laboratorio" ? "Fecha (lunes a viernes)" : "Fecha"} error={errores.fecha}>
                <input className="input" type="date" min={hoyISO()} {...attrs("fecha")}
                  value={datos.fecha} onChange={set("fecha")} />
              </Grupo>
              <div className="ss-row" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <Grupo id="inicio" label={datos.tipo === "laboratorio" ? "Desde" : "Desde (opcional)"} error={errores.inicio}>
                  <input className="input" type="time" {...attrs("inicio")} value={datos.inicio} onChange={set("inicio")} />
                </Grupo>
                <Grupo id="fin" label={datos.tipo === "laboratorio" ? "Hasta" : "Hasta (opcional)"} error={errores.fin}>
                  <input className="input" type="time" {...attrs("fin")} value={datos.fin} onChange={set("fin")} />
                </Grupo>
              </div>
            </div>

            {datos.tipo === "laboratorio" && (
              <div className="ss-group" role="radiogroup" aria-labelledby="lab-label">
                <span id="lab-label" className="ss-label">Laboratorio</span>
                <p className="dd-section-sub" style={{ marginBottom: 8 }}>
                  {finde
                    ? "Elige una fecha de lunes a viernes para seleccionar un laboratorio."
                    : hayRango
                      ? "Los laboratorios ocupados en ese horario no se pueden seleccionar."
                      : "Indica fecha y horas para ver quÃ© laboratorios estÃ¡n libres."}
                </p>
                {errorOcupacion && <p className="ss-error" role="alert">{errorOcupacion}</p>}
                <div className="ss-labs">
                  {labs.map((l) => {
                    const id = l;
                    const activo = datos.lab === id;
                    const estado = estadoLab(id);
                    const bloqueado = estado === "ocupado" || finde || (!!datos.fecha && !finde && !!errorOcupacion);
                    return (
                      <button
                        key={id} type="button" role="radio" aria-checked={activo} disabled={bloqueado}
                        className={`ss-lab ${activo ? "is-selected" : ""} ${bloqueado ? "is-ocupado" : ""}`}
                        onClick={() => {
                          if (bloqueado) return;
                          setDatos((d) => ({ ...d, lab: id }));
                          setErrores((er) => ({ ...er, lab: undefined }));
                        }}
                      >
                        <span className="ss-lab__icon"><Monitor size={18} /></span>
                        <span className="ss-lab__name">Laboratorio {id}</span>
                        {estado && (
                          <span
                            className="mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={estado === "ocupado"
                              ? { background: "var(--dd-danger-soft)", color: "var(--dd-danger)" }
                              : { background: "var(--dd-ok-bg)", color: "var(--dd-ok-fg)" }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full"
                              style={{ background: estado === "ocupado" ? "var(--dd-danger)" : "var(--dd-ok)" }} />
                            {estado === "ocupado" ? "Ocupado" : "Libre"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {errores.lab && <p className="ss-error" role="alert">{errores.lab}</p>}
              </div>
            )}

            <Grupo
              id="detalle"
              label={datos.tipo === "equipos" ? "Equipos prestados" : "Detalle (opcional)"}
              error={errores.detalle}
            >
              <textarea className="input" rows={2} {...attrs("detalle")} value={datos.detalle}
                onChange={set("detalle")}
                placeholder={datos.tipo === "equipos" ? "Ej: 1 proyector, 2 cables HDMI" : "Ej: CapacitaciÃ³n para 30 personas"} />
            </Grupo>

            {datos.tipo === "equipos" && (
              <div className="ss-group">
                <label htmlFor="codigo-bien" className="ss-label">CÃ³digos de los bienes (opcional)</label>
                <input
                  id="codigo-bien" className="input" value={codigoTxt}
                  onChange={(e) => setCodigoTxt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); agregarCodigo(codigoTxt); }
                  }}
                  onBlur={() => codigoTxt.trim() && agregarCodigo(codigoTxt)}
                  placeholder="Escribe el cÃ³digo y pulsa Enter"
                />
                {codigos.length > 0 && (
                  <ul style={{ display: "grid", gap: 6, marginTop: 8, padding: 0, listStyle: "none" }}>
                    {codigos.map((c) => {
                      const b = infoBienes[c];
                      return (
                        <li key={c} className="tt-meta" style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
                          <Barcode size={14} />
                          <span>
                            <strong>{c}</strong>
                            {b === undefined
                              ? " Â· buscandoâ€¦"
                              : b
                                ? ` Â· ${b.detalle}${b.marca ? ` (${b.marca})` : ""}`
                                : " Â· no estÃ¡ en el inventario"}
                          </span>
                          <button type="button" className="ss-link" onClick={() => quitarCodigo(c)} aria-label={`Quitar ${c}`}>
                            Quitar
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            <Grupo id="motivo" label="Motivo (opcional)">
              <input className="input" id="motivo" value={datos.motivo} onChange={set("motivo")}
                placeholder="Ej: Convenio de vinculaciÃ³n" />
            </Grupo>

            {sinRed && <p className="ss-error" role="status">{mensajeSinRed(conexion)}</p>}
            {error && !sinRed && <p className="ss-error" role="alert">{error}</p>}

            <div className="ss-actions">
              <button type="button" className="ss-btn ss-btn--danger"
                onClick={() => { setFormAbierto(false); setErrores({}); setVinculo(null); limpiarCodigos(); }}>
                Cancelar
              </button>
              <div className="ss-actions__nav">
                <button
                  type="submit" className="ss-btn ss-btn--primary"
                  disabled={guardando || sinRed} style={estiloSinRed}
                >
                  <Check size={16} /> {guardando ? "Guardandoâ€¦" : sinRed ? "Sin conexiÃ³n" : "Registrar prÃ©stamo"}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="dd-chips" role="tablist" aria-label="Filtrar prÃ©stamos">
          {FILTROS.map((f) => (
            <button key={f.id} role="tab" aria-selected={filtro === f.id}
              className={`dd-chip ${filtro === f.id ? "is-active" : ""}`}
              onClick={() => setFiltro(f.id)}>
              {f.t} ({contar(f.id)})
            </button>
          ))}
        </div>

        {!formAbierto && error && <p className="ss-error" role="alert">{error}</p>}

        {cargando ? (
          <p className="dd-section-sub" style={{ marginTop: 14 }}>Cargando prÃ©stamosâ€¦</p>
        ) : visibles.length === 0 ? (
          <div className="dd-empty" role="status">
            <span className="dd-empty__icon"><ClipboardCheck size={28} /></span>
            <p className="dd-empty__title">No hay prÃ©stamos</p>
            <p className="dd-empty__text">
              {items.length > 0 ? "No hay prÃ©stamos con este estado." : "Cuando registres un prÃ©stamo, aparecerÃ¡ aquÃ­."}
            </p>
          </div>
        ) : (
          <div className="dd-list">
            {visibles.map((p) => {
              const abierto = cerrando === p.id;
              return (
                <article key={p.id} className="dd-card" data-estado={CSS_ESTADO[p.estado]}>
                  <div className="dd-card__top">
                    <span className="dd-card__avatar">
                      {p.tipo === "laboratorio" ? <Monitor size={20} /> : <Package size={20} />}
                    </span>
                    <div className="dd-card__info">
                      <h3 className="dd-card__name">
                        {p.tipo === "laboratorio" ? `Laboratorio ${p.lab}` : "PrÃ©stamo de equipos"}
                      </h3>
                      <p className="dd-card__place">{p.institucion}, recibe {p.solicitante}</p>
                    </div>
                    <span className="dd-badge">{BADGE[p.estado].i}{BADGE[p.estado].t}</span>
                  </div>

                  <p className="tt-meta">
                    {fechaLarga(p.fecha)}
                    {p.inicio && p.fin ? `, ${p.inicio} - ${p.fin}` : ""}
                    {p.contacto ? ` Â· Contacto: ${p.contacto}` : ""}
                  </p>
                  {p.correo && (
                    <p className="tt-meta">
                      <strong>Correo:</strong> {p.correo}
                      {p.solicitanteId ? " Â· Cuenta vinculada (recibe avisos)" : ""}
                    </p>
                  )}
                  {p.detalle && <p className="tt-meta"><strong>Detalle:</strong> {p.detalle}</p>}
                  {p.bienesCodigos.length > 0 && (
                    <p className="tt-meta"><strong>CÃ³digos:</strong> {p.bienesCodigos.join(", ")}</p>
                  )}
                  {p.motivo && <p className="tt-meta"><strong>Motivo:</strong> {p.motivo}</p>}
                  {p.obsDevolucion && <p className="tt-meta"><strong>Al cerrar:</strong> {p.obsDevolucion}</p>}

                  {p.estado === "prestado" && !abierto && (
                    <div className="dd-card__actions" style={{ justifyContent: "flex-end" }}>
                      <div className="tt-btns">
                        <button className="dd-btn dd-btn--danger" onClick={() => { setCerrando(p.id); setObs(""); }}>
                          <Check /> Cerrar prÃ©stamo
                        </button>
                      </div>
                    </div>
                  )}

                  {abierto && (
                    <div className="tt-reject">
                      <label htmlFor={`obs-${p.id}`} className="ss-label">ObservaciÃ³n al cerrar (opcional)</label>
                      <textarea id={`obs-${p.id}`} className="input" rows={2} value={obs}
                        onChange={(e) => setObs(e.target.value)}
                        placeholder="Ej: Se devolviÃ³ completo, sin daÃ±os" />
                      {sinRed && <p className="ss-error" role="status">{mensajeSinRed(conexion)}</p>}
                      <div className="tt-btns">
                        <button className="dd-btn dd-btn--ghost" onClick={() => setCerrando(null)}>Volver</button>
                        <button className="dd-btn dd-btn--danger" disabled={sinRed} style={estiloSinRed}
                          onClick={() => cerrar(p.id, "cancelado")}>
                          <X /> Cancelar prÃ©stamo
                        </button>
                        <button className="dd-btn dd-btn--primary" disabled={sinRed} style={estiloSinRed}
                          onClick={() => cerrar(p.id, "devuelto")}>
                          <Check /> Marcar devuelto
                        </button>
                      </div>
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