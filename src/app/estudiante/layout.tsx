import RutaRol from "@/components/Perfil/RutaRol";

export default function EstudianteLayout({ children }: { children: React.ReactNode }) {
  return <RutaRol roles={["estudiante"]}>{children}</RutaRol>;
}