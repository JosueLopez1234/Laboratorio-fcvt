"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Monitor, Check, ArrowLeft, ArrowRight, Send } from "lucide-react";
import ShellDocente, { MENU_ESTUDIANTE } from "@/components/docente/ShellDocente";
import { Firma } from "@/components/layouts/ui";
import { CARRERAS, PERIODOS } from "@/lib/types/datos";
import { cargarLaboratorios } from "@/lib/servicios/laboratorios";
import {
  crearReserva, choqueConClase, mensajeError, cargarOcupacionFecha, type OcupacionDia,
} from "@/lib/servicios/reservas";
import { cargarHorarios, type Bloque } from "@/lib/types/horarios";
import { usePerfil } from "@/lib/perfil/perfil";
import { subirFirma } from "@/lib/types/firmas";
import { useConexion, mensajeSinRed } from "@/lib/servicios/conexion";

const CAPACIDAD_FALLBACK = 40;
const PASOS = ["AcadÃ©mico", "Horario", "Detalles", "RevisiÃ³n"];
const MSG_FINDE = "La ULEAM no atiende sÃ¡bados ni domingos. Elige un dÃ­a de lunes a viernes.";

type Datos = {
  carrera: string; asignatura: string; periodo: string;
  fecha: string; lab: string; inicio: string; fin: string;
  estudiantes: string; actividad: string; cedula: string; motivoEspecial: string;
  tipoDocente: "clase" | "examen";
};
type Errores = Partial<Record<keyof Datos, string>>;

const INICIAL: Datos = {
  carrera: CARRERAS[0] ?? "",
  asignatura: "",
  periodo: PERIODOS[0] ?? "",
  fecha: "", lab: "", inicio: "", fin: "",
  estudiantes: "", actividad: "", cedula: "", motivoEspecial: "",
  tipoDocente: "clase",
};

const hoy = () => {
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

function validar(paso: number, d: Datos, esEst: boolean, capacidadMax: number): Errores {
  const e: Errores = {};
  if (paso === 0) {
    if (!d.asignatura.trim())
      e.asignatura = esEst ? "Escribe el nombre de la actividad o proyecto." : "Escribe el nombre de la asignatura.";
  }
  if (paso === 1) {
    if (!d.fecha) e.fecha = "Elige la fecha de la actividad.";
    else if (d.fecha < hoy()) e.fecha = "La fecha no puede ser anterior a hoy.";
    else if (esFinDeSemana(d.fecha)) e.fecha = MSG_FINDE;
    if (!d.lab) e.lab = "Elige un laboratorio.";
    if (!d.inicio) e.inicio = "Indica la hora de inicio.";
    if (!d.fin) e.fin = "Indica la hora de fin.";
    else if (d.inicio && d.fin <= d.inicio) e.fin = "La hora de fin debe ser posterior a la de inicio.";
  }
  if (paso === 2) {
    const n = Number(d.estudiantes);
    if (!d.estudiantes || !Number.isInteger(n) || n < 1)
      e.estudiantes = "Indica cuantas personas asistiran.";
    else if (n > capacidadMax)
      e.estudiantes = `El laboratorio admite hasta ${capacidadMax} personas.`;
    if (!/^\d{10}$/.test(d.cedula)) e.cedula = "La cédula debe tener 10 dígitos.";
    if (esEst && d.motivoEspecial.trim().length < 10)
      e.motivoEspecial = "Explica el motivo (comunidad, vinculación, evento...). Mínimo 10 caracteres.";
  }
  return e;
}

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

function formatoFecha(iso: string) {
  if (!iso) return "â€”";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export default function FormSolicitud({ modo }: { modo: "docente" | "estudiante" }) {
  const esEst = modo === "estudiante";
  const menu = esEst ? MENU_ESTUDIANTE : undefined;
  const rutaReservas = esEst ? "/estudiante/reservas" : "/docente/reservas";

  const perfil = usePerfil();
  const { estado: conexion } = useConexion();
  const sinRed = conexion !== "ok";

  const [paso, setPaso] = useState(0);
  const [datos, setDatos] = useState<Datos>(INICIAL);
  const [errores, setErrores] = useState<Errores>({});
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState("");
  const [horarios, setHorarios] = useState<Record<string, Bloque[][]>>({});
  const [labs, setLabs] = useState<Awaited<ReturnType<typeof cargarLaboratorios>>>([]);
  const [reservasDia, setReservasDia] = useState<OcupacionDia[]>([]);
  const [errorOcupacion, setErrorOcupacion] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [errFirma, setErrFirma] = useState("");

  useEffect(() => {
    cargarHorarios().then(setHorarios).catch(() => {});
    cargarLaboratorios(true).then(setLabs).catch(() => {});
  }, []);

  useEffect(() => {
    if (!datos.fecha || esFinDeSemana(datos.fecha)) {
      setReservasDia([]);
      setErrorOcupacion("");
      return;
    }
    setErrorOcupacion("");
    cargarOcupacionFecha(datos.fecha)
      .then((data) => {
        setReservasDia(data);
        setErrorOcupacion("");
      })
      .catch((err) => {
        setReservasDia([]);
        setErrorOcupacion(mensajeError(err));
      });
  }, [datos.fecha]);

  const finde = esFinDeSemana(datos.fecha);
  const labSeleccionado = labs.find((l) => l.id === datos.lab);
  const capacidadMax = labSeleccionado?.capacidad ?? CAPACIDAD_FALLBACK;
  const hayRango = !!(datos.inicio && datos.fin && datos.fin > datos.inicio);
  const textoOcupado = hayRango ? "Ocupado" : "Ocupado ahora";
  const textoLibre = hayRango ? "Libre" : "Libre ahora";

  const estadoLab = (l: string): "ocupado" | "libre" | null => {
    if (!datos.fecha || esFinDeSemana(datos.fecha)) return null;
    let a: number, b: number;
    if (hayRango) {
      a = aH(datos.inicio);
      b = aH(datos.fin);
    } else if (datos.fecha === hoy()) {
      const n = new Date();
      a = n.getHours() + n.getMinutes() / 60;
      b = a + 0.01;
    } else {
      return null;
    }
    const dia = (new Date(`${datos.fecha}T00:00:00`).getDay() + 6) % 7;
    const clase = dia <= 4 && (horarios[l]?.[dia] ?? []).some(([i, f]) => a < f && i < b);
    if (clase) return "ocupado";
    if (errorOcupacion) return null;
    const reserva = reservasDia.some((r) => r.lab === l && a < r.fin && r.ini < b);
    return reserva ? "ocupado" : "libre";
  };

  useEffect(() => {
    if (datos.lab && (esFinDeSemana(datos.fecha) || estadoLab(datos.lab) === "ocupado")) {
      setDatos((d) => ({ ...d, lab: "" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.fecha, datos.inicio, datos.fin, horarios, reservasDia]);

  const set = (k: keyof Datos) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = e.target.value;
      setDatos((d) => ({ ...d, [k]: valor }));
      setErrores((er) => ({
        ...er,
        [k]: k === "fecha" && esFinDeSemana(valor) ? MSG_FINDE : undefined,
      }));
    };

  const alCambiarFirma = (f: string | null) => {
    setFirma(f);
    if (f) setErrFirma("");
  };

  const ir = (n: number) => {
    setPaso(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const siguiente = async () => {
    const er = validar(paso, datos, esEst, capacidadMax);
    if (paso === 1 && datos.lab && estadoLab(datos.lab) === "ocupado") {
      er.lab = `El Laboratorio ${datos.lab} estÃ¡ ocupado en ese horario. Elige otro.`;
    }
    if (paso === 1 && datos.fecha && !esFinDeSemana(datos.fecha) && errorOcupacion) {
      er.lab = "No se pudo verificar la ocupaciÃ³n de los laboratorios. Intenta de nuevo.";
    }
    if (Object.keys(er).length === 0 && paso === 1) {
      try {
        const choque = await choqueConClase(datos.lab, datos.fecha, datos.inicio, datos.fin);
        if (choque) er.lab = choque;
      } catch { /* el tecnico lo verá al aprobar */ }
    }
    let sinFirma = false;
    if (paso === 2 && !firma) {
      setErrFirma("Firma en el recuadro antes de continuar.");
      sinFirma = true;
    }
    setErrores(er);
    if (Object.keys(er).length === 0 && !sinFirma) ir(paso + 1);
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paso !== 3 || enviando) return;
    if (sinRed) {
      setErrorEnvio(mensajeSinRed(conexion));
      return;
    }
    setEnviando(true);
    setErrorEnvio("");
    try {
      const firmaUrl = firma ? await subirFirma(firma) : undefined;
      await crearReserva({
        lab: datos.lab, fecha: datos.fecha, inicio: datos.inicio, fin: datos.fin,
        carrera: datos.carrera, periodo: datos.periodo, asignatura: datos.asignatura,
        estudiantes: Number(datos.estudiantes), actividad: datos.actividad,
        cedula: datos.cedula.trim(),
        firmaUrl,
        tipo: esEst ? "especial" : datos.tipoDocente,
        motivoEspecial: esEst ? datos.motivoEspecial.trim() : undefined,
      });
      setEnviado(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErrorEnvio(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  const nueva = () => {
    setDatos(INICIAL);
    setErrores({});
    setErrorEnvio("");
    setErrorOcupacion("");
    setFirma(null);
    setErrFirma("");
    setPaso(0);
    setEnviado(false);
  };

  const attrs = (k: keyof Datos) => ({
    id: k,
    "aria-invalid": errores[k] ? true : undefined,
    "aria-describedby": errores[k] ? `${k}-err` : undefined,
  });

  if (enviado) {
    return (
      <ShellDocente menu={menu}>
        <div className="ss-card ss-done" role="status">
          <span className="ss-done__icon"><Check size={30} strokeWidth={3} /></span>
          <h1 className="ss-done__title">Solicitud enviada</h1>
          <p className="ss-done__text">
            El tecnico revisara¡ tu solicitud del {formatoFecha(datos.fecha)}, de {datos.inicio} a {datos.fin},
            en el Laboratorio {datos.lab}. VerÃ¡s el estado en Mis reservas.
          </p>
          <div className="ss-actions ss-actions--center">
            <button type="button" className="ss-btn ss-btn--ghost" onClick={nueva}>Hacer otra solicitud</button>
            <Link href={rutaReservas} className="ss-btn ss-btn--primary">Ir a mis reservas</Link>
          </div>
        </div>
      </ShellDocente>
    );
  }

  return (
    <ShellDocente menu={menu}>
      <h1 className="dd-title">{esEst ? "Solicitud especial de laboratorio" : "Solicitar laboratorio"}</h1>
      <p className="dd-subtitle">Completa los 4 pasos y el tecnico revisara¡ tu solicitud.</p>

      <div className="ss-card">
        <ol className="ss-steps" aria-label="Progreso de la solicitud">
          {PASOS.map((p, i) => (
            <li
              key={p}
              className={`ss-step ${i < paso ? "is-done" : i === paso ? "is-current" : ""}`}
              aria-current={i === paso ? "step" : undefined}
            >
              <span className="ss-step__dot">{i < paso ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
              <span className="ss-step__label">{p}</span>
            </li>
          ))}
        </ol>

        <form onSubmit={enviar} noValidate>
          {/* Paso 1 */}
          <fieldset className="ss-fieldset" hidden={paso !== 0}>
            <legend className="ss-legend">Datos academicos</legend>
            {esEst && (
              <p className="dd-section-sub" style={{ marginBottom: 12 }}>
                Los estudiantes solo pueden solicitar laboratorios en casos especiales (vinculación con la
                comunidad, eventos, proyectos). Si un docente ya tiene el laboratorio en ese horario, no
                podrás seleccionarlo.
              </p>
            )}
            <Grupo id="nombre" label="Nombres y apellidos">
              <input className="input" id="nombre" value={perfil?.nombre ?? ""} readOnly />
            </Grupo>
            <div className="ss-row">
              <Grupo id="carrera" label="Carrera">
                <select className="input" {...attrs("carrera")} value={datos.carrera} onChange={set("carrera")}>
                  {CARRERAS.map((c: string) => <option key={c}>{c}</option>)}
                </select>
              </Grupo>
              <Grupo id="periodo" label="Peri­odo académico">
                <select className="input" {...attrs("periodo")} value={datos.periodo} onChange={set("periodo")}>
                  {PERIODOS.map((p: string) => <option key={p}>{p}</option>)}
                </select>
              </Grupo>
            </div>
            <Grupo
              id="asignatura"
              label={esEst ? "Actividad o proyecto" : "Asignatura"}
              error={errores.asignatura}
            >
              <input
                className="input" {...attrs("asignatura")} value={datos.asignatura}
                onChange={set("asignatura")}
                placeholder={esEst ? "Ej: Taller de informática para la comunidad" : "Ej: Programación Web"}
              />
            </Grupo>
          </fieldset>

          {/* Paso 2 */}
          <fieldset className="ss-fieldset" hidden={paso !== 1}>
            <legend className="ss-legend">Laboratorio y horario</legend>
            <Grupo id="fecha" label="Fecha (lunes a viernes)" error={errores.fecha}>
              <input className="input" type="date" min={hoy()} {...attrs("fecha")} value={datos.fecha} onChange={set("fecha")} />
            </Grupo>

            <div className="ss-row">
              <Grupo id="inicio" label="Hora de inicio" error={errores.inicio}>
                <input className="input" type="time" {...attrs("inicio")} value={datos.inicio} onChange={set("inicio")} />
              </Grupo>
              <Grupo id="fin" label="Hora de fin" error={errores.fin}>
                <input className="input" type="time" {...attrs("fin")} value={datos.fin} onChange={set("fin")} />
              </Grupo>
            </div>

            <div className="ss-group" role="radiogroup" aria-labelledby="lab-label">
              <span id="lab-label" className="ss-label">Laboratorio solicitado</span>
              {finde ? (
                <p className="dd-section-sub" style={{ marginBottom: 8 }}>
                  Elige una fecha de lunes a viernes para poder seleccionar un laboratorio.
                </p>
              ) : hayRango ? (
                <p className="dd-section-sub" style={{ marginBottom: 8 }}>
                  Los laboratorios ocupados en ese horario no se pueden seleccionar.
                </p>
              ) : null}
              {errorOcupacion && <p className="ss-error" role="alert">{errorOcupacion}</p>}
              <div className="ss-labs">
                {labs.length === 0 && (
                  <p className="dd-section-sub">No hay laboratorios disponibles.</p>
                )}
                {labs.map((l) => {
                  const id = l.id;
                  const activo = datos.lab === id;
                  const estado = estadoLab(id);
                  const bloqueado = estado === "ocupado" || finde || (!!datos.fecha && !finde && !!errorOcupacion);
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      disabled={bloqueado}
                      className={`ss-lab ${activo ? "is-selected" : ""} ${bloqueado ? "is-ocupado" : ""}`}
                      onClick={() => {
                        if (bloqueado) return;
                        setDatos((d) => ({ ...d, lab: id }));
                        setErrores((er) => ({ ...er, lab: undefined }));
                      }}
                    >
                      <span className="ss-lab__icon"><Monitor size={18} /></span>
                      <span className="ss-lab__name">Laboratorio {id}</span>
                      <span className="ss-lab__meta">Hasta {l.capacidad} personas</span>
                      {estado && (
                        <span
                          className="mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={
                            estado === "ocupado"
                              ? { background: "var(--dd-danger-soft)", color: "var(--dd-danger)" }
                              : { background: "var(--dd-ok-bg)", color: "var(--dd-ok-fg)" }
                          }
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: estado === "ocupado" ? "var(--dd-danger)" : "var(--dd-ok)" }}
                          />
                          {estado === "ocupado" ? textoOcupado : textoLibre}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {errores.lab && <p className="ss-error" role="alert">{errores.lab}</p>}
            </div>
          </fieldset>

          {/* Paso 3 */}
          <fieldset className="ss-fieldset" hidden={paso !== 2}>
            <legend className="ss-legend">Detalles</legend>

            {!esEst && (
              <Grupo id="tipoDocente" label="Tipo de reserva">
                <select
                  className="input" id="tipoDocente"
                  value={datos.tipoDocente} onChange={set("tipoDocente")}
                >
                  <option value="clase">Clase / práctica</option>
                  <option value="examen">Examen</option>
                </select>
              </Grupo>
            )}

            <div className="ss-row">
              <Grupo id="estudiantes" label={esEst ? "N.º de asistentes" : "N.º de estudiantes"} error={errores.estudiantes}>
                <input
                  className="input" type="number" min={1} max={capacidadMax}
                  placeholder={`Máx. ${capacidadMax}`}
                  {...attrs("estudiantes")} value={datos.estudiantes} onChange={set("estudiantes")}
                />
              </Grupo>
              <Grupo id="cedula" label="Cédula del solicitante" error={errores.cedula}>
                <input
                  className="input" inputMode="numeric" maxLength={10} placeholder="10 dígitos"
                  {...attrs("cedula")} value={datos.cedula}
                  onChange={(e) => {
                    e.target.value = e.target.value.replace(/\D/g, "");
                    set("cedula")(e);
                  }}
                />
              </Grupo>
            </div>

            {esEst && (
              <Grupo id="motivoEspecial" label="Motivo de la solicitud" error={errores.motivoEspecial}>
                <textarea
                  className="input" rows={3} {...attrs("motivoEspecial")}
                  value={datos.motivoEspecial} onChange={set("motivoEspecial")}
                  placeholder="Ej: Taller de alfabetizaciÃ³n digital para la comunidad de San Mateo"
                />
              </Grupo>
            )}

            <Grupo id="actividad" label="Actividad a realizar (opcional)">
              <textarea
                className="input" rows={3} {...attrs("actividad")} value={datos.actividad}
                onChange={set("actividad")} placeholder="Ej: Práctica de consultas SQL con el grupo A"
              />
            </Grupo>
            <Firma label="Firma del solicitante" onChange={alCambiarFirma} />
            {errFirma && <p className="ss-error" role="alert">{errFirma}</p>}
          </fieldset>

          {/* Paso 4 */}
          <fieldset className="ss-fieldset" hidden={paso !== 3}>
            <legend className="ss-legend">Revisa tu solicitud</legend>
            <Resumen
              titulo="Datos academicos" onEditar={() => ir(0)}
              filas={[
                ["Solicitante", perfil?.nombre ?? "â€”"],
                ["Carrera", datos.carrera],
                [esEst ? "Actividad" : "Asignatura", datos.asignatura],
                ["Periodo", datos.periodo],
              ]}
            />
            <Resumen
              titulo="Laboratorio y horario" onEditar={() => ir(1)}
              filas={[
                ["Fecha", formatoFecha(datos.fecha)],
                ["Laboratorio", datos.lab ? `Laboratorio ${datos.lab}` : "â€”"],
                ["Horario", `${datos.inicio || "â€”"} - ${datos.fin || "â€”"}`],
              ]}
            />
            <Resumen
              titulo="Detalles" onEditar={() => ir(2)}
              filas={[
                ...(!esEst
                  ? [["Tipo", datos.tipoDocente === "examen" ? "Examen" : "Clase / práctica"] as [string, string]]
                  : []),
                [esEst ? "Asistentes" : "Estudiantes", datos.estudiantes || "â€”"],
                ["Cédula", datos.cedula || "â€”"],
                ...(esEst ? [["Motivo", datos.motivoEspecial.trim() || "â€”"] as [string, string]] : []),
                ["Actividad", datos.actividad.trim() || "Sin especificar"],
                ["Firma", firma ? "Registrada" : "Falta firmar"],
              ]}
            />
          </fieldset>

          {paso === 3 && sinRed && (
            <p className="ss-error" role="status">{mensajeSinRed(conexion)}</p>
          )}
          {errorEnvio && !(paso === 3 && sinRed) && <p className="ss-error" role="alert">{errorEnvio}</p>}

          <div className="ss-actions">
            <Link href="/" className="ss-btn ss-btn--danger">Cancelar</Link>
            <div className="ss-actions__nav">
              {paso > 0 && (
                <button type="button" className="ss-btn ss-btn--ghost" onClick={() => ir(paso - 1)}>
                  <ArrowLeft size={16} /> Atrás
                </button>
              )}
              {paso < 3 ? (
                <button type="button" className="ss-btn ss-btn--primary" onClick={siguiente}>
                  Siguiente <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  type="submit"
                  className="ss-btn ss-btn--primary"
                  disabled={enviando || sinRed}
                  style={sinRed ? { opacity: 0.5, cursor: "not-allowed" } : undefined}
                >
                  <Send size={16} /> {enviando ? "Enviando¦" : sinRed ? "Sin conexion" : "Enviar solicitud"}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </ShellDocente>
  );
}

function Resumen({
  titulo, filas, onEditar,
}: { titulo: string; filas: [string, string][]; onEditar: () => void }) {
  return (
    <section className="ss-sum">
      <div className="ss-sum__head">
        <h3 className="ss-sum__title">{titulo}</h3>
        <button type="button" className="ss-link" onClick={onEditar}>Editar</button>
      </div>
      <dl className="ss-sum__list">
        {filas.map(([k, v]) => (
          <div key={k} className="ss-sum__row">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}