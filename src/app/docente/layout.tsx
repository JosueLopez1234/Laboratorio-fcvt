import RutaRol from "@/components/Perfil/RutaRol";

export default function DocenteLayout({ children }: { children: React.ReactNode }) {
  return <RutaRol roles={["docente"]}>{children}</RutaRol>;
}