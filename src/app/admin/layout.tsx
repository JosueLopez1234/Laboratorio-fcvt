import RutaRol from "@/components/Perfil/RutaRol";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <RutaRol roles={["admin"]}>{children}</RutaRol>;
}
