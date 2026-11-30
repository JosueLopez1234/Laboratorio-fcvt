# Laboratorios FCVT · ULEAM

App de la Facultad de Ciencias de la Vida y Tecnología (ULEAM) para gestionar los laboratorios 103, 201, 202, 203, 204 y 206: reservas, registro de acceso, fallas y mantenimiento, material, actas de compromiso, préstamos externos e inventario.

Roles: **estudiante**, **docente**, **técnico** y **admin**.

## Tecnologías

- Next.js 16 (App Router, `output: "export"`), React 19, TypeScript
- Tailwind CSS 4 y CSS propio (`src/app/styles/`)
- Supabase (Auth, Postgres con RLS, Storage, notificaciones)
- Capacitor 8 para Android (notificaciones locales y push)

## Requisitos

- Node.js 20 o superior
- Android Studio (para generar el APK)
- Un proyecto de Supabase

## Instalación

```bash
git clone https://github.com/JosueLopez1234/Laboratorio-fcvt.git
cd Laboratorio-fcvt
npm install
```

## Variables de entorno

Crea `.env.local` en la raíz (no se sube a Git):

```
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu_clave_anon
```

## Base de datos

1. En Supabase abre **SQL Editor** y ejecuta completo el esquema inicial.
2. Aplica después los cambios posteriores (tipo de reserva, préstamos, accesos, firmas).
3. Crea tu primer usuario y vuélvelo administrador:

```sql
update public.perfiles set rol = 'admin'
where id = (select id from auth.users where email = 'tu_correo@uleam.edu.ec');
```

## Desarrollo

```bash
npm run dev      # http://localhost:3000
npm run lint
npm run build
```

## Generar la app Android

```bash
npm run build:app    # next build + cap sync android
npm run android      # abre Android Studio
```

Para las notificaciones push coloca `google-services.json` en `android/app/`.

### APK firmado (release)

1. En Android Studio: **Build > Generate Signed App Bundle / APK > APK**.
2. Crea o elige tu llave (`.jks`) y variante **release**.
3. El archivo queda en `android/app/release/app-release.apk`.

Antes de cada entrega sube `versionCode` y `versionName` en `android/app/build.gradle`.

**Importante:** guarda la llave `.jks` y sus contraseñas fuera del repositorio y haz copia. Sin ella no se puede actualizar la app instalada.

## Estructura

```
src/
  app/          rutas: docente, estudiante, tecnico, admin, login
  components/   formularios, dashboards, shell, modales
  lib/          servicios (Supabase), perfil, notificaciones, tipos
android/        proyecto Capacitor
```

## Autor

Eduardo Josué López López · Tecnología de la Información, ULEAM
Tutora: Ing. Viviana Katiuska García Macías