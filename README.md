# Laboratorios FCVT — ULEAM

Aplicación web/móvil para la gestión de laboratorios de la Facultad de Ciencias de la Vida y Tecnología (ULEAM). Permite administrar reservas de laboratorios, registro de ingreso/salida, reporte de fallas, mantenimiento, solicitudes de material, actas de compromiso, préstamos externos e inventario.

## Roles

- **Estudiante**: acta de compromiso, solicitud de laboratorio, mis reservas, reporte de fallas.
- **Docente**: reserva de laboratorio, registro de acceso, reporte de incidencias, solicitud de material.
- **Técnico**: solicitudes, mantenimiento, inventario, préstamos, accesos.
- **Administrador**: funciones de técnico + gestión de usuarios.

## Stack

- **Frontend**: Next.js 16 (App Router, exportación estática), React 19, TypeScript.
- **Estilos**: Tailwind CSS 4 + CSS por módulos en `src/app/styles/`.
- **Backend**: Supabase (Auth, Postgres con RLS, Storage, RPC/triggers).
- **Móvil**: Capacitor 8 (Android), notificaciones locales y push.

## Requisitos

- Node.js 20+
- npm
- Proyecto de Supabase configurado
- Android Studio (solo para generar/depurar APK)

## Instalación

```bash
git clone https://github.com/JosueLopez1234/Laboratorio-fcvt.git
cd Laboratorio-fcvt
npm install
```

## Variables de entorno

Crear un archivo `.env.local` en la raíz (no se versiona). Definir:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

> No incluir valores reales en el repositorio. Usar las credenciales del proyecto Supabase correspondiente.

## Base de datos (Supabase)

- Esquema base: `supabase/migrations/20261203000000_esquema_inicial.sql`.
- Ejecutar el SQL en el SQL Editor de Supabase y aplicar cambios posteriores según corresponda.
- Para asignar rol admin a un usuario existente (ejecutar manualmente en SQL Editor):

```sql
update public.perfiles
set rol = 'admin'
where id = (select id from auth.users where email = 'correo@dominio.com');
```

## Scripts

```bash
npm run dev       # Servidor de desarrollo (http://localhost:3000)
npm run lint      # ESLint
npm run build     # Build de producción (export estático)
npm run start     # Servidor Next.js (modo no export)
npm run build:app # Build web + sincronización con Android (Capacitor)
npm run android   # Abre el proyecto Android en Android Studio
```

## Generar APK con Android Studio

1. Configurar `.env.local` con las variables de Supabase.
2. Generar build web y sincronizar Android:
   ```bash
   npm run build:app
   ```
3. Abrir Android Studio:
   ```bash
   npm run android
   ```
4. En Android Studio: **Build > Build Bundle(s) / APK(s) > Build APK(s)** (debug) o **Build > Generate Signed Bundle / APK** (release).
5. Para release, usar una keystore (`.jks`) propia y variante **release**. El APK firmado se genera en `android/app/release/`.

Notas:
- Para push notifications en Android, colocar `google-services.json` en `android/app/` (no versionar credenciales sensibles).
- Antes de una nueva entrega, actualizar `versionCode` y `versionName` en `android/app/build.gradle`.
- Guardar la keystore y contraseñas fuera del repositorio.

## Estructura de carpetas

```text
src/
  app/                 # Rutas (App Router): docente, estudiante, tecnico, admin, login
  components/          # UI reutilizable, formularios, dashboards, shells, modales
  lib/                 # Servicios Supabase, perfil/auth, notificaciones, tipos/utilidades
  app/styles/          # Estilos CSS
public/                # Recursos estáticos (logos, iconos, etc.)
supabase/
  migrations/          # SQL de esquema/migraciones
android/               # Proyecto Android (Capacitor)
capacitor.config.ts    # Configuración de Capacitor
next.config.ts         # Configuración de Next.js
```

## Autor

Eduardo Josué López López — Tecnología de la Información, ULEAM.  
Tutora: Ing. Viviana Katiuska García Macías.