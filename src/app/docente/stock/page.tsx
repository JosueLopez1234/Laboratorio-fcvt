"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ArrowLeft, ArrowRight, Send, Minus, Plus } from "lucide-react";
import ShellDocente from "@/components/docente/ShellDocente";
import { Firma } from "@/components/layouts/ui";
import { PERIODOS } from "@/lib/types/datos";
import { cargarLaboratorios } from "@/lib/servicios/laboratorios";
import { crearSolicitudMaterial } from "@/lib/servicios/material";
import { mensajeError } from "@/lib/servicios/reservas";
import { subirFirma } from "@/lib/types/firmas";
import { usePerfil } from "@/lib/perfil/perfil";
import { useConexion, mensajeSinRed } from "@/lib/servicios/conexion";

const PASOS = ["Solicitud", "Materiales", "RevisiÃ³n"];

const MATERIALES = [
  "Cable HDMI", "Cable Ethernet", "Cable VGA", "Cable de poder para proyector",
  "Disco duro", "Mouse", "Teclado", "Otros",
];
const MAX_CANT = 99;

type Datos = { lab: string; periodo: string; carrera: string; justificacion: string; otros: string };
type Errores = Partial<Record<"lab" | "carrera" | "materiales" | "otros", string>>;

const hoy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

const INICIAL: Datos = { lab: "", periodo: PERIODOS[0] ?? "", carrera: "", justificacion: "", otros: "" };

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

export default function Stock() {
  const perfil = usePerfil();
  const nombre = perfil?.nombre ?? "";
  const { estado: conexion } = useConexion();
  const sinRed = conexion !== "ok";

  const [paso, setPaso] = useState(0);
  const [datos, setDatos] = useState<Datos>(INICIAL);
  const [mats, setMats] = useState<Record<string, number>>({});
  const [errores, setErrores] = useState<Errores>({});
  const [firma, setFirma] = useState<string | null>(null);
  const [errFirma, setErrFirma] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState("");
  const [fecha] = useState(hoy);
  const [labs, setLabs] = useState<string[]>([]);

  useEffect(() => {
    cargarLaboratorios(true).then((d) => setLabs(d.map((x) => x.id))).catch(() => {});
  }, []);

  const set = (k: keyof Datos) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setDatos((d) => ({ ...d, [k]: e.target.value }));
      setErrores((er) => ({ ...er, [k]: undefined }));
    };

  const toggle = (m: string) => {
    setMats((prev) => {
      const n = { ...prev };
      if (m in n) delete n[m];
      else n[m] = 1;
      return n;
    });
    setErrores((er) => ({ ...er, materiales: undefined }));
  };

  const cambiar = (m: string, delta: number) =>
    setMats((prev) => ({ ...prev, [m]: Math.min(MAX_CANT, Math.max(1, (prev[m] ?? 1) + delta)) }));

  const validar = (p: number): Errores => {
    const e: Errores = {};
    if (p === 0) {
      if (!datos.lab) e.lab = "Elige el laboratorio que recibirÃ¡ el material.";
      if (!datos.carrera.trim()) e.carrera = "Escribe la carrera o la asignatura.";
    }
    if (p === 1) {
      if (Object.keys(mats).length === 0) e.materiales = "Elige al menos un material.";
      if ("Otros" in mats && !datos.otros.trim()) e.otros = "Indica quÃ© otro material necesitas.";
    }
    return e;
  };

  const alCambiarFirma = (f: string | null) => {
    setFirma(f);
    if (f) setErrFirma("");
  };

  const ir = (n: number) => {
    setPaso(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const siguiente = () => {
    const er = validar(paso);
    setErrores(er);
    if (Object.keys(er).length === 0) ir(paso + 1);
  };

  const lista = Object.entries(mats);
  const totalUnidades = lista.reduce((s, [, c]) => s + c, 0);
  const nombreMat = (m: string) => (m === "Otros" ? `Otros: ${datos.otros.trim() || "â€”"}` : m);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paso !== 2 || enviando) return;
    if (sinRed) {
      setErrorEnvio(mensajeSinRed(conexion));
      return;
    }
    if (!firma) {
      setErrFirma("Firma en el recuadro antes de enviar.");
      return;
    }
    setEnviando(true);
    setErrorEnvio("");
    try {
      const firmaUrl = await subirFirma(firma);
      await crearSolicitudMaterial({
        lab: datos.lab,
        periodo: datos.periodo,
        carrera: datos.carrera,
        items: lista.map(([m, c]) => ({ material: nombreMat(m), cantidad: c })),
        justificacion: datos.justificacion,
        firmaUrl,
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
    setMats({});
    setErrores({});
    setFirma(null);
    setErrFirma("");
    setErrorEnvio("");
    setPaso(0);
    setEnviado(false);
  };

  const attrs = (k: keyof Errores) => ({
    id: k,
    "aria-invalid": errores[k] ? true : undefined,
    "aria-describedby": errores[k] ? `${k}-err` : undefined,
  });

  if (enviado) {
    return (
      <ShellDocente>
        <div className="ss-card ss-done" role="status">
          <span className="ss-done__icon"><Check size={30} strokeWidth={3} /></span>
          <h1 className="ss-done__title">Solicitud de material enviada</h1>
          <p className="ss-done__text">
            Pediste {totalUnidades} {totalUnidades === 1 ? "unidad" : "unidades"} para el Laboratorio {datos.lab}.
            El tÃ©cnico revisarÃ¡ tu solicitud.
          </p>
          <div className="ss-actions ss-actions--center">
            <button type="button" className="ss-btn ss-btn--ghost" onClick={nueva}>Hacer otra solicitud</button>
            <Link href="/" className="ss-btn ss-btn--primary">Volver al dashboard</Link>
          </div>
        </div>
      </ShellDocente>
    );
  }

  return (
    <ShellDocente>
      <h1 className="dd-title">Solicitar material</h1>
      <p className="dd-subtitle">Pide cables y equipos para tu laboratorio en 3 pasos.</p>

      <div className="ss-card">
        <ol className="ss-steps ss-steps--3" aria-label="Progreso de la solicitud">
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
            <legend className="ss-legend">Datos de la solicitud</legend>
            <div className="ss-row">
              <Grupo id="nombre" label="Nombre y apellidos">
                <input className="input" id="nombre" value={nombre} readOnly />
              </Grupo>
              <Grupo id="fecha" label="Fecha de solicitud">
                <input className="input" id="fecha" value={fecha} readOnly />
              </Grupo>
            </div>
            <div className="ss-row">
              <Grupo id="lab" label="Laboratorio" error={errores.lab}>
                <select className="input" {...attrs("lab")} value={datos.lab} onChange={set("lab")}>
                  <option value="">Selecciona un laboratorio</option>
                  {labs.map((l) => (
                    <option key={l} value={l}>Laboratorio {l}</option>
                  ))}
                </select>
              </Grupo>
              <Grupo id="periodo" label="PerÃ­odo acadÃ©mico">
                <select className="input" id="periodo" value={datos.periodo} onChange={set("periodo")}>
                  {PERIODOS.map((p: string) => <option key={p}>{p}</option>)}
                </select>
              </Grupo>
            </div>
            <Grupo id="carrera" label="Carrera / asignatura" error={errores.carrera}>
              <input
                className="input" {...attrs("carrera")} value={datos.carrera} onChange={set("carrera")}
                placeholder="Ej: IngenierÃ­a en Software / Redes"
              />
            </Grupo>
          </fieldset>

          {/* Paso 2 */}
          <fieldset className="ss-fieldset" hidden={paso !== 1}>
            <legend className="ss-legend">Â¿QuÃ© material necesitas?</legend>
            <div className="ss-group">
              <span id="mats-label" className="ss-label">Toca los que necesites y ajusta la cantidad</span>
              <div className="ss-mats" role="group" aria-labelledby="mats-label">
                {MATERIALES.map((m) => {
                  const activo = m in mats;
                  return (
                    <div key={m} className={`ss-mat ${activo ? "is-selected" : ""}`}>
                      <button
                        type="button" role="checkbox" aria-checked={activo}
                        className="ss-mat__main" onClick={() => toggle(m)}
                      >
                        <span className="ss-mat__check">{activo && <Check size={12} strokeWidth={3} />}</span>
                        <span className="ss-mat__name">{m}</span>
                      </button>
                      {activo && (
                        <div className="ss-qty" role="group" aria-label={`Cantidad de ${m}`}>
                          <button type="button" aria-label="Disminuir cantidad" onClick={() => cambiar(m, -1)}>
                            <Minus size={14} />
                          </button>
                          <span aria-live="polite">{mats[m]}</span>
                          <button type="button" aria-label="Aumentar cantidad" onClick={() => cambiar(m, 1)}>
                            <Plus size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {errores.materiales && <p className="ss-error" role="alert">{errores.materiales}</p>}
            </div>

            {"Otros" in mats && (
              <Grupo id="otros" label="Â¿QuÃ© otro material?" error={errores.otros}>
                <input
                  className="input" {...attrs("otros")} value={datos.otros} onChange={set("otros")}
                  placeholder="Ej: Adaptador USB-C a HDMI"
                />
              </Grupo>
            )}

            <Grupo id="justificacion" label="JustificaciÃ³n del pedido (opcional)">
              <textarea
                className="input" rows={3} id="justificacion" value={datos.justificacion}
                onChange={set("justificacion")} placeholder="Ej: Los cables del laboratorio estÃ¡n daÃ±ados"
              />
            </Grupo>
          </fieldset>

          {/* Paso 3 */}
          <fieldset className="ss-fieldset" hidden={paso !== 2}>
            <legend className="ss-legend">Revisa y firma</legend>

            <section className="ss-sum">
              <div className="ss-sum__head">
                <h3 className="ss-sum__title">Solicitud</h3>
                <button type="button" className="ss-link" onClick={() => ir(0)}>Editar</button>
              </div>
              <dl className="ss-sum__list">
                <Fila k="Solicitante" v={nombre || "â€”"} />
                <Fila k="Fecha" v={fecha} />
                <Fila k="Laboratorio" v={datos.lab ? `Laboratorio ${datos.lab}` : "â€”"} />
                <Fila k="PerÃ­odo" v={datos.periodo} />
                <Fila k="Carrera / asignatura" v={datos.carrera || "â€”"} />
              </dl>
            </section>

            <section className="ss-sum">
              <div className="ss-sum__head">
                <h3 className="ss-sum__title">Materiales ({totalUnidades})</h3>
                <button type="button" className="ss-link" onClick={() => ir(1)}>Editar</button>
              </div>
              <dl className="ss-sum__list">
                {lista.map(([m, c]) => <Fila key={m} k={`Ã— ${c}`} v={nombreMat(m)} />)}
                <Fila k="JustificaciÃ³n" v={datos.justificacion.trim() || "Sin especificar"} />
              </dl>
            </section>

            <Firma label="Firma del solicitante" onChange={alCambiarFirma} />
            {errFirma && <p className="ss-error" role="alert">{errFirma}</p>}
          </fieldset>

          {paso === 2 && sinRed && (
            <p className="ss-error" role="status">{mensajeSinRed(conexion)}</p>
          )}
          {errorEnvio && !(paso === 2 && sinRed) && <p className="ss-error" role="alert">{errorEnvio}</p>}

          <div className="ss-actions">
            <Link href="/" className="ss-btn ss-btn--danger">Cancelar</Link>
            <div className="ss-actions__nav">
              {paso > 0 && (
                <button type="button" className="ss-btn ss-btn--ghost" onClick={() => ir(paso - 1)}>
                  <ArrowLeft size={16} /> AtrÃ¡s
                </button>
              )}
              {paso < 2 ? (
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
                  <Send size={16} /> {enviando ? "Enviandoâ€¦" : sinRed ? "Sin conexiÃ³n" : "Enviar solicitud"}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </ShellDocente>
  );
}

function Fila({ k, v }: { k: string; v: string }) {
  return (
    <div className="ss-sum__row">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}