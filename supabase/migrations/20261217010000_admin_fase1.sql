-- =====================================================================
-- Fase 1 (admin): funciones/permisos de administración + ajustes de esquema
-- Proyecto: Laboratorios FCVT
-- Fecha: 2026-12-17
--
-- NOTA: Este archivo es una migración NUEVA. No ejecutarla automáticamente.
-- Revisado contra: supabase/migrations/20261203000000_esquema_inicial.sql
-- (no duplica es_tecnico_o_admin, proteger_perfil ni "admin gestiona perfiles";
--  los reemplaza/ajusta de forma compatible donde la fase lo exige).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Función de autorización para admin activo
-- ---------------------------------------------------------------------
alter table public.perfiles
  add column if not exists activo boolean not null default true;

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.perfiles
    where id = auth.uid()
      and rol = 'admin'
      and activo = true
  );
$$;

revoke all on function public.es_admin() from public;
grant execute on function public.es_admin() to authenticated;

comment on function public.es_admin() is
  'Retorna true solo si el usuario autenticado actual es admin activo.';

-- ---------------------------------------------------------------------
-- 2) Laboratorios: metadatos y baja lógica
-- ---------------------------------------------------------------------
alter table public.laboratorios
  add column if not exists activo boolean not null default true,
  add column if not exists nombre text,
  add column if not exists ubicacion text;

comment on column public.laboratorios.activo is
  'Baja lógica: false oculta el laboratorio de operación sin borrar historial.';
comment on column public.laboratorios.nombre is
  'Nombre descriptivo opcional del laboratorio.';
comment on column public.laboratorios.ubicacion is
  'Ubicación/referencia física opcional del laboratorio.';

-- ---------------------------------------------------------------------
-- 3) Políticas de laboratorios: lectura para autenticados, escritura solo admin
--    (reemplaza la política anterior "gestionar laboratorios" que permitía técnicos)
-- ---------------------------------------------------------------------
drop policy if exists "gestionar laboratorios" on public.laboratorios;
drop policy if exists "admin crea laboratorios" on public.laboratorios;
drop policy if exists "admin actualiza laboratorios" on public.laboratorios;
drop policy if exists "admin elimina laboratorios" on public.laboratorios;

create policy "admin crea laboratorios"
on public.laboratorios
for insert
to authenticated
with check (public.es_admin());

create policy "admin actualiza laboratorios"
on public.laboratorios
for update
to authenticated
using (public.es_admin())
with check (public.es_admin());

create policy "admin elimina laboratorios"
on public.laboratorios
for delete
to authenticated
using (public.es_admin());

-- La política existente "leer laboratorios" (select using true) se mantiene.

-- ---------------------------------------------------------------------
-- 4) Perfiles.activo (ya agregado arriba) + política de gestión admin coherente
-- ---------------------------------------------------------------------
drop policy if exists "admin gestiona perfiles" on public.perfiles;
create policy "admin gestiona perfiles"
on public.perfiles
for update
to authenticated
using (public.es_admin())
with check (public.es_admin());

-- ---------------------------------------------------------------------
-- 5) Protección de perfiles:
--    (a) un admin no puede quitarse su propio rol ni desactivarse
--    (b) el sistema no puede quedarse sin ningún admin activo
--    También conserva las protecciones existentes de la migración inicial.
-- ---------------------------------------------------------------------
create or replace function public.proteger_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  admins_activos integer;
begin
  if auth.uid() is not null then
    -- Nadie puede cambiar su propio rol.
    if new.rol is distinct from old.rol and old.id = auth.uid() then
      raise exception 'No puedes cambiar tu propio rol';
    end if;

    -- Nadie puede desactivar su propia cuenta.
    if new.activo is distinct from old.activo
       and old.id = auth.uid()
       and coalesce(new.activo, false) = false then
      raise exception 'No puedes desactivar tu propia cuenta';
    end if;

    -- Solo un admin activo puede cambiar rol, asignación de rol, estado activo o correo.
    if public.es_admin() is distinct from true then
      new.rol := old.rol;
      new.rol_asignado := old.rol_asignado;
      new.activo := old.activo;
      new.correo := old.correo;
    end if;
  end if;

  -- El sistema no puede quedarse sin ningún admin activo.
  if (old.rol = 'admin' and coalesce(old.activo, true) = true)
     and (new.rol is distinct from 'admin' or coalesce(new.activo, false) = false) then
    select count(*)
      into admins_activos
    from public.perfiles
    where rol = 'admin'
      and activo = true
      and id <> old.id;

    if coalesce(admins_activos, 0) = 0 then
      raise exception 'No puedes quitar o desactivar al último administrador activo';
    end if;
  end if;

  return new;
end;
$$;

-- El trigger "proteger_perfil" ya existe (before update on public.perfiles).
-- No se recrea para evitar duplicados; usa la función reemplazada arriba.

-- ---------------------------------------------------------------------
-- 6) Auditoría de cambios de rol
-- ---------------------------------------------------------------------
create table if not exists public.auditoria_roles (
  id bigint generated always as identity primary key,
  cambiado_por uuid references public.perfiles(id) on delete set null,
  usuario_id uuid not null references public.perfiles(id) on delete cascade,
  rol_anterior text not null,
  rol_nuevo text not null,
  creado_en timestamptz not null default now(),
  constraint auditoria_roles_rol_anterior_check
    check (rol_anterior in ('estudiante', 'docente', 'tecnico', 'admin')),
  constraint auditoria_roles_rol_nuevo_check
    check (rol_nuevo in ('estudiante', 'docente', 'tecnico', 'admin'))
);

create index if not exists auditoria_roles_usuario_id_idx
  on public.auditoria_roles (usuario_id, creado_en desc);

create index if not exists auditoria_roles_cambiado_por_idx
  on public.auditoria_roles (cambiado_por, creado_en desc);

comment on table public.auditoria_roles is
  'Historial de cambios de rol en perfiles. Solo lectura para administradores.';

create or replace function public.registrar_auditoria_rol()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.rol is distinct from old.rol then
    insert into public.auditoria_roles (cambiado_por, usuario_id, rol_anterior, rol_nuevo)
    values (auth.uid(), old.id, old.rol, new.rol);
  end if;
  return new;
end;
$$;

drop trigger if exists auditoria_roles_perfiles on public.perfiles;
create trigger auditoria_roles_perfiles
after update of rol on public.perfiles
for each row
execute function public.registrar_auditoria_rol();

alter table public.auditoria_roles enable row level security;

drop policy if exists "admin lee auditoria roles" on public.auditoria_roles;
create policy "admin lee auditoria roles"
on public.auditoria_roles
for select
to authenticated
using (public.es_admin());

-- Sin políticas insert/update/delete para clientes: la inserción la hace el trigger
-- (SECURITY DEFINER) y no se permite modificación/borrado desde la app.

-- ---------------------------------------------------------------------
-- Ajuste de consistencia (opcional seguro): notificar solo técnicos/admins activos
-- ---------------------------------------------------------------------
create or replace function public.notificar_tecnicos(
  p_titulo text,
  p_mensaje text,
  p_href text default null,
  p_etiqueta text default null
) returns void
language sql
security definer
set search_path = 'public'
as $$
  insert into public.notificaciones (usuario_id, titulo, mensaje, href, etiqueta_href)
  select id, p_titulo, p_mensaje, p_href, p_etiqueta
  from public.perfiles
  where rol in ('tecnico', 'admin')
    and activo = true
$$;

revoke execute on function public.notificar_tecnicos(text, text, text, text)
  from public, anon, authenticated;

commit;
