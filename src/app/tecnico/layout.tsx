import RutaRol from "@/components/Perfil/RutaRol";

export default function TecnicoLayout({ children }: { children: React.ReactNode }) {
  return <RutaRol roles={["tecnico", "admin"]}>{children}</RutaRol>;
}