-- =====================================================================
-- Laboratorios FCVT - esquema inicial versionado
-- Base: "Esquema de laboratorio FCVT.txt" + estado actual de Supabase
-- Proyecto: rujgavkbzplnkswrueck (laboratorios-fcvt)
-- Fecha de reconstruccion: 2026-12-03
--
-- Este archivo representa el esquema completo para un proyecto nuevo.
-- No ejecutarlo sobre la base actual: alli las tablas ya existen.
-- =====================================================================
create extension if not exists btree_gist;

-- =====================================================================
-- TABLAS
-- =====================================================================

-- ---------- Perfiles y roles ----------
create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '',
  cedula text,
  rol text not null default 'estudiante',
  creado_en timestamptz not null default now(),
  correo text,                         -- cambio posterior: correo de auth.users
  rol_asignado boolean not null default false, -- cambio posterior: rol fijado por admin
  constraint perfiles_rol_check
    check (rol in ('estudiante','docente','tecnico','admin'))
);
create index perfiles_correo_idx on public.perfiles (correo);

-- ---------- Catalogo ----------
create table public.laboratorios (
  id text primary key,
  capacidad int not null default 40,
  constraint laboratorios_capacidad_check check (capacidad > 0)
);
insert into public.laboratorios (id) values
  ('103'),('201'),('202'),('203'),('204'),('206');

create table public.horarios (
  id bigint generated always as identity primary key,
  laboratorio_id text not null references public.laboratorios(id),
  dia smallint not null,               -- 1 = lunes ... 5 = viernes
  hora_inicio smallint not null,
  hora_fin smallint not null,
  asignatura text not null,
  docente text not null,
  constraint horarios_dia_check check (dia between 1 and 5),
  constraint horarios_hora_inicio_check check (hora_inicio between 0 and 23),
  constraint horarios_hora_fin_check check (hora_fin between 1 and 24),
  constraint horarios_check check (hora_fin > hora_inicio)
);

-- ---------- Reservas de laboratorio ----------
create table public.reservas (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references public.perfiles(id),
  laboratorio_id text not null references public.laboratorios(id),
  fecha date not null,
  hora_inicio time not null,
  hora_fin time not null,
  carrera text not null,
  periodo text not null,
  asignatura text not null,
  estudiantes int not null,
  actividad text,
  estado text not null default 'pendiente',
  motivo_rechazo text,
  creado_en timestamptz not null default now(),
  firma_url text,                      -- cambio posterior: firma del solicitante
  tipo text not null default 'clase',  -- cambio posterior: clase / especial / examen
  motivo_especial text,                -- cambio posterior
  cedula text,                         -- cambio posterior: cedula del solicitante
  constraint reservas_estudiantes_check check (estudiantes between 1 and 40),
  constraint reservas_estado_check
    check (estado in ('pendiente','aprobada','rechazada','cancelada','finalizada')),
  constraint reservas_tipo_check
    check (tipo in ('clase','especial','examen')),
  constraint reservas_check check (hora_fin > hora_inicio),
  constraint reservas_solo_laborables
    check (extract(isodow from fecha) between 1 and 5),
  constraint especial_requiere_motivo
    check (tipo in ('clase','examen')
           or length(btrim(coalesce(motivo_especial,''))) >= 10)
);

-- Dos reservas aprobadas no pueden cruzarse en el mismo laboratorio.
alter table public.reservas add constraint reservas_sin_cruce
  exclude using gist (
    laboratorio_id with =,
    tsrange(fecha + hora_inicio, fecha + hora_fin) with &&
  ) where (estado = 'aprobada');

-- ---------- Solicitudes de material ----------
create table public.solicitudes_material (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references public.perfiles(id),
  laboratorio_id text not null references public.laboratorios(id),
  periodo text not null,
  carrera text not null,
  items jsonb not null,                 -- [{"material":"Mouse","cantidad":2}]
  justificacion text,
  estado text not null default 'pendiente',
  motivo_rechazo text,
  creado_en timestamptz not null default now(),
  firma_url text,                      -- cambio posterior
  constraint solicitudes_material_estado_check
    check (estado in ('pendiente','aprobada','rechazada'))
);

-- ---------- Fallas y mantenimiento ----------
create table public.fallas (
  id uuid primary key default gen_random_uuid(),
  reportado_por uuid not null references public.perfiles(id),
  equipo text not null,
  aula text not null,
  carrera text,
  periodo text,
  fecha date,                          -- cambio posterior: fecha reportada de la falla
  tipos text[] not null default '{}',
  descripcion text,
  estado text not null default 'abierta',
  tecnico_id uuid references public.perfiles(id),
  diagnostico text,
  repuestos text,
  firma_url text,                      -- cambio posterior: firma del técnico
  creado_en timestamptz not null default now(),
  constraint fallas_estado_check
    check (estado in ('abierta','reparacion','resuelta','baja'))
);

-- ---------- Actas de compromiso ----------
create table public.actas (
  id uuid primary key default gen_random_uuid(),
  estudiante_id uuid not null references public.perfiles(id),
  carrera text not null,
  periodo text not null,
  laboratorio_id text references public.laboratorios(id), -- cambio posterior: laboratorio del acta
  fecha date not null,
  estudiantes jsonb not null,           -- [{"cedula":"...","nombre":"..."}]
  firma_url text,                       -- la imagen de la firma va en Storage
  creado_en timestamptz not null default now()
);

-- ---------- Registro de acceso ----------
create table public.accesos (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references public.perfiles(id),
  laboratorio_id text not null references public.laboratorios(id),
  fecha date not null,
  hora_entrada time not null,
  hora_salida time not null,
  equipos_en_orden boolean not null,
  observaciones text,
  creado_en timestamptz not null default now(),
  firma_url text,                      -- cambio posterior
  pcs text[] not null default '{}',    -- cambio posterior: PCs usados
  constraint accesos_check check (hora_salida > hora_entrada)
);

-- ---------- Prestamos a entidades externas ----------
create table public.prestamos (
  id uuid primary key default gen_random_uuid(),
  registrado_por uuid not null references public.perfiles(id),
  solicitante text not null,
  institucion text not null,
  contacto text,
  tipo text not null,
  laboratorio_id text references public.laboratorios(id),
  detalle text,
  fecha date not null,
  hora_inicio time,
  hora_fin time,
  motivo text,
  estado text not null default 'prestado',
  obs_devolucion text,
  devuelto_en timestamptz,
  creado_en timestamptz not null default now(),
  correo text,
  solicitante_id uuid references public.perfiles(id),
  bienes_codigos text[] not null default '{}',
  constraint prestamos_tipo_check
    check (tipo in ('laboratorio','equipos')),
  constraint prestamos_estado_check
    check (estado in ('prestado','devuelto','cancelado')),
  constraint prestamos_correo_check
    check (correo is null or correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint prestamos_check
    check (tipo <> 'laboratorio' or laboratorio_id is not null),
  constraint prestamos_check1
    check (tipo <> 'equipos' or length(btrim(coalesce(detalle,''))) > 0)
);

-- ---------- Inventario de bienes ----------
create table public.bienes_inventario (
  id uuid primary key default gen_random_uuid(),
  clave_origen text not null,
  hoja text not null,
  facultad text not null,
  fila_excel int not null,
  item text not null default '',
  cantidad numeric not null default 0,
  detalle text not null default '',
  marca text not null default '',
  serie text not null default '',
  codigo text not null default '',
  custodio_anterior text not null default '',
  observacion_1 text not null default '',
  observacion_2 text not null default '',
  custodio text not null default '',
  ubicacion text not null default '',
  grupo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  en_laboratorio boolean not null default false,
  constraint bienes_inventario_clave_origen_key unique (clave_origen),
  constraint bienes_inventario_hoja_check
    check (hoja in ('INFORMATICA','AGROPECUARIA','BIOLOGIA PESQUERA')),
  constraint bienes_inventario_cantidad_check check (cantidad >= 0)
);
create index bienes_inventario_clave_origen_idx
  on public.bienes_inventario (clave_origen);
create index bienes_inventario_codigo_idx
  on public.bienes_inventario (codigo);
create index bienes_inventario_hoja_fila_idx
  on public.bienes_inventario (hoja, fila_excel);

-- ---------- Notificaciones y dispositivos ----------
create table public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles(id) on delete cascade,
  titulo text not null,
  mensaje text not null,
  href text,
  etiqueta_href text,
  leida boolean not null default false,
  creado_en timestamptz not null default now()
);
create index notificaciones_usuario_id_leida_creado_en_idx
  on public.notificaciones (usuario_id, leida, creado_en desc);

create table public.dispositivos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles(id) on delete cascade,
  token text not null unique,           -- token FCM del telefono
  plataforma text not null default 'android',
  actualizado_en timestamptz not null default now()
);

-- =====================================================================
-- FUNCIONES
-- =====================================================================

-- ---------- Perfiles y roles ----------
create or replace function public.rol_actual() returns text
language sql stable security definer set search_path to 'public' as $$
  select rol from public.perfiles where id = auth.uid()
$$;

create or replace function public.es_tecnico() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce(public.rol_actual() in ('tecnico','admin'), false)
$$;

-- Al registrarse alguien se crea su perfil SIEMPRE como estudiante.
-- El rol nunca se toma de lo que envia el usuario.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.perfiles (id, nombre, correo)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end $$;

create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null then
    if new.rol is distinct from old.rol and old.id = auth.uid() then
      raise exception 'No puedes cambiar tu propio rol';
    end if;
    if public.rol_actual() is distinct from 'admin' then
      new.correo := old.correo;
      new.rol_asignado := old.rol_asignado;
    end if;
  end if;
  return new;
end $$;

-- ---------- Avisos automaticos (los crea la base de datos, no la app) ----------
create or replace function public.notificar(
  p_usuario uuid,
  p_titulo text,
  p_mensaje text,
  p_href text default null,
  p_etiqueta text default null
) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.notificaciones (usuario_id, titulo, mensaje, href, etiqueta_href)
  values (p_usuario, p_titulo, p_mensaje, p_href, p_etiqueta)
$$;

create or replace function public.notificar_tecnicos(
  p_titulo text,
  p_mensaje text,
  p_href text default null,
  p_etiqueta text default null
) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.notificaciones (usuario_id, titulo, mensaje, href, etiqueta_href)
  select id, p_titulo, p_mensaje, p_href, p_etiqueta
  from public.perfiles
  where rol in ('tecnico','admin')
$$;

-- Nadie puede llamarlas desde la app (evita spam); solo los triggers.
revoke execute on function public.notificar(uuid, text, text, text, text)
  from public, anon, authenticated;
revoke execute on function public.notificar_tecnicos(text, text, text, text)
  from public, anon, authenticated;

create or replace function public.avisar_reserva() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    perform public.notificar_tecnicos(
      case new.tipo
        when 'examen'   then 'Nueva reserva para examen'
        when 'especial' then 'Nueva solicitud especial de laboratorio'
        else 'Nueva solicitud de laboratorio'
      end,
      'Laboratorio ' || new.laboratorio_id || ', ' || to_char(new.fecha, 'DD/MM/YYYY') || ', '
        || to_char(new.hora_inicio, 'HH24:MI') || ' - ' || to_char(new.hora_fin, 'HH24:MI'),
      '/tecnico/solicitudes', 'Revisar');
  elsif new.estado is distinct from old.estado
        and new.estado in ('aprobada','rechazada') then
    perform public.notificar(
      new.docente_id,
      case new.estado when 'aprobada' then 'Reserva aprobada' else 'Reserva rechazada' end,
      'Laboratorio ' || new.laboratorio_id || ' del ' || to_char(new.fecha, 'DD/MM/YYYY')
        || coalesce('. Motivo: ' || new.motivo_rechazo, ''),
      '/', 'Ver reserva');
  end if;
  return new;
end $$;

create or replace function public.avisar_falla() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    -- Un técnico que registra un mantenimiento no debe recibir el aviso
    -- de "Nueva falla reportada" por su propio registro.
    if not (public.es_tecnico() and new.reportado_por = auth.uid()) then
      perform public.notificar_tecnicos(
        'Nueva falla reportada',
        new.equipo || ' en ' || new.aula,
        '/tecnico/mantenimiento',
        'Ver falla'
      );
    end if;
  elsif new.estado is distinct from old.estado then
    perform public.notificar(new.reportado_por, 'Tu reporte cambio de estado',
      new.equipo || ' en ' || new.aula || ': ' || new.estado, '/', 'Ver reporte');
  end if;
  return new;
end $$;

create or replace function public.avisar_material() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    perform public.notificar_tecnicos('Nueva solicitud de material',
      'Para el Laboratorio ' || new.laboratorio_id, '/tecnico/solicitudes', 'Revisar');
  elsif new.estado is distinct from old.estado then
    perform public.notificar(new.docente_id,
      case new.estado when 'aprobada' then 'Material aprobado' else 'Material rechazado' end,
      'Solicitud para el Laboratorio ' || new.laboratorio_id, '/docente/stock', 'Ver solicitud');
  end if;
  return new;
end $$;

create or replace function public.avisar_prestamo() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  v_texto text;
begin
  if new.solicitante_id is null then
    return new;
  end if;

  v_texto := case when new.tipo = 'laboratorio'
                  then 'Laboratorio ' || coalesce(new.laboratorio_id, '')
                  else 'Equipos' end
             || ' del ' || to_char(new.fecha, 'DD/MM/YYYY');

  if tg_op = 'INSERT' then
    perform public.notificar(new.solicitante_id, 'Préstamo registrado', v_texto, '/', 'Ver');
  elsif new.estado is distinct from old.estado then
    perform public.notificar(
      new.solicitante_id,
      case new.estado when 'devuelto' then 'Préstamo cerrado' else 'Préstamo cancelado' end,
      v_texto, '/', 'Ver');
  end if;
  return new;
end $$;

-- ---------- Validaciones de disponibilidad ----------
create or replace function public.lab_ocupado(
  p_lab text,
  p_fecha date,
  p_ini time,
  p_fin time
) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.reservas r
    where r.laboratorio_id = p_lab and r.fecha = p_fecha
      and r.estado = 'aprobada'
      and p_ini < r.hora_fin and r.hora_inicio < p_fin
  ) or exists (
    select 1 from public.horarios h
    where h.laboratorio_id = p_lab
      and h.dia = extract(isodow from p_fecha)
      and p_ini < make_time(h.hora_fin,0,0)
      and make_time(h.hora_inicio,0,0) < p_fin
  )
$$;

create or replace function public.validar_reserva() returns trigger
language plpgsql as $$
begin
  if new.estado = 'aprobada' and exists (
    select 1 from public.horarios h
    where h.laboratorio_id = new.laboratorio_id
      and h.dia = extract(isodow from new.fecha)
      and new.hora_inicio < make_time(h.hora_fin, 0, 0)
      and make_time(h.hora_inicio, 0, 0) < new.hora_fin
  ) then
    raise exception 'El laboratorio tiene clase en ese horario';
  end if;
  return new;
end $$;

create or replace function public.validar_reserva_especial() returns trigger
language plpgsql as $$
begin
  if new.tipo = 'especial'
     and public.lab_ocupado(new.laboratorio_id, new.fecha, new.hora_inicio, new.hora_fin) then
    raise exception 'El laboratorio ya está ocupado en ese horario';
  end if;
  return new;
end $$;

create or replace function public.validar_prestamo() returns trigger
language plpgsql as $$
begin
  if new.tipo = 'laboratorio' and new.estado = 'prestado' then
    if new.hora_inicio is null or new.hora_fin is null then
      raise exception 'Indica la hora de inicio y fin del préstamo';
    end if;
    if exists (
      select 1 from public.reservas r
      where r.laboratorio_id = new.laboratorio_id and r.fecha = new.fecha
        and r.estado = 'aprobada'
        and r.hora_inicio < new.hora_fin and new.hora_inicio < r.hora_fin
    ) then
      raise exception 'El laboratorio ya está ocupado por una reserva aprobada en ese horario';
    end if;
    if exists (
      select 1 from public.horarios h
      where h.laboratorio_id = new.laboratorio_id
        and h.dia = extract(isodow from new.fecha)
        and new.hora_inicio < make_time(h.hora_fin, 0, 0)
        and make_time(h.hora_inicio, 0, 0) < new.hora_fin
    ) then
      raise exception 'El laboratorio tiene clase en ese horario';
    end if;
    if exists (
      select 1 from public.prestamos p
      where p.id <> new.id and p.tipo = 'laboratorio' and p.estado = 'prestado'
        and p.laboratorio_id = new.laboratorio_id and p.fecha = new.fecha
        and p.hora_inicio < new.hora_fin and new.hora_inicio < p.hora_fin
    ) then
      raise exception 'El laboratorio ya está prestado en ese horario';
    end if;
  end if;
  return new;
end $$;

-- Cambio: se marca como SECURITY DEFINER para que la validación pueda leer
-- public.prestamos aunque el usuario que inserta/actualiza la reserva
-- (docente o estudiante) no tenga permiso SELECT sobre prestamos por RLS.
-- Sin esto, el EXISTS puede no "ver" el préstamo activo y dejar pasar un
-- choque. Se fija search_path = public por seguridad.
-- La lógica de negocio se conserva exactamente igual.
create or replace function public.validar_reserva_prestamo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado in ('pendiente','aprobada') and exists (
    select 1 from public.prestamos p
    where p.tipo = 'laboratorio' and p.estado = 'prestado'
      and p.laboratorio_id = new.laboratorio_id and p.fecha = new.fecha
      and p.hora_inicio < new.hora_fin and new.hora_inicio < p.hora_fin
  ) then
    raise exception 'El laboratorio está prestado a una entidad externa en ese horario';
  end if;
  return new;
end $$;

-- Cambio: evita que un no técnico modifique campos de una reserva por API.
-- La RLS ya limita el flujo normal, pero este trigger lo refuerza en BD:
-- - no técnico: solo puede cambiar "estado" y únicamente de pendiente -> cancelada
-- - técnico/admin: sin restricción (necesita aprobar/rechazar y otros ajustes)
-- - auth.uid() null: permite actualizaciones internas (SQL admin/migraciones)
-- No rompe: cancelar reserva desde la app ni aprobar/rechazar del técnico.
create or replace function public.proteger_reserva_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Permite actualizaciones internas (sin sesión JWT), p. ej. SQL admin/migraciones.
  if auth.uid() is null then
    return new;
  end if;

  if public.es_tecnico() then
    return new;
  end if;

  -- Cualquier cambio fuera de "estado" queda bloqueado para no técnicos.
  if to_jsonb(new) - 'estado' is distinct from to_jsonb(old) - 'estado' then
    raise exception 'No puedes modificar los datos de la reserva; solo puedes cancelarla.';
  end if;

  -- Si cambia estado, solo se permite pendiente -> cancelada.
  if new.estado is distinct from old.estado then
    if not (old.estado = 'pendiente' and new.estado = 'cancelada') then
      raise exception 'Solo puedes cancelar una reserva pendiente (de pendiente a cancelada).';
    end if;
  end if;

  return new;
end $$;

-- ---------- Consultas de ocupacion ----------
create or replace function public.ocupacion_fecha(p_fecha date)
returns table (
  laboratorio_id text,
  hora_inicio time,
  hora_fin time
)
language sql stable security definer set search_path to 'public' as $$
  select laboratorio_id, hora_inicio, hora_fin
  from public.reservas
  where estado = 'aprobada' and fecha = p_fecha
$$;

create or replace function public.prestamos_fecha(p_fecha date)
returns table (
  laboratorio_id text,
  hora_inicio time,
  hora_fin time
)
language sql stable security definer set search_path to 'public' as $$
  select laboratorio_id, hora_inicio, hora_fin
  from public.prestamos
  where tipo = 'laboratorio' and estado = 'prestado' and fecha = p_fecha
    and hora_inicio is not null and hora_fin is not null
$$;

-- ---------- Dispositivos ----------
create or replace function public.registrar_dispositivo(p_token text)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.dispositivos (usuario_id, token, plataforma, actualizado_en)
  values (auth.uid(), p_token, 'android', now())
  on conflict (token) do update
    set usuario_id = auth.uid(), actualizado_en = now();
end $$;

create or replace function public.quitar_dispositivo(p_token text)
returns void
language sql security definer set search_path to 'public' as $$
  delete from public.dispositivos
  where token = p_token and usuario_id = auth.uid()
$$;

-- =====================================================================
-- TRIGGERS
-- =====================================================================
create trigger al_crear_usuario after insert on auth.users
for each row execute function public.crear_perfil();

create trigger proteger_perfil before update on public.perfiles
for each row execute function public.proteger_perfil();

create trigger validar_reserva before insert or update on public.reservas
for each row execute function public.validar_reserva();

create trigger validar_reserva_especial before insert on public.reservas
for each row execute function public.validar_reserva_especial();

create trigger validar_reserva_prestamo before insert or update on public.reservas
for each row execute function public.validar_reserva_prestamo();

create trigger proteger_reserva_update before update on public.reservas
for each row execute function public.proteger_reserva_update();

create trigger avisar_reserva after insert or update on public.reservas
for each row execute function public.avisar_reserva();

create trigger avisar_falla after insert or update on public.fallas
for each row execute function public.avisar_falla();

create trigger avisar_material after insert or update on public.solicitudes_material
for each row execute function public.avisar_material();

create trigger validar_prestamo before insert or update on public.prestamos
for each row execute function public.validar_prestamo();

create trigger avisar_prestamo after insert or update on public.prestamos
for each row execute function public.avisar_prestamo();

-- Push notifications (trigger): usa public.enviar_push() (ver función; sin secretos en repo).
create trigger enviar_push after insert on public.notificaciones
for each row execute function public.enviar_push();

-- =====================================================================
-- SEGURIDAD: Row Level Security en todas las tablas
-- Sin una politica que lo permita, nadie puede leer ni escribir.
-- =====================================================================
alter table public.perfiles enable row level security;
alter table public.laboratorios enable row level security;
alter table public.horarios enable row level security;
alter table public.reservas enable row level security;
alter table public.solicitudes_material enable row level security;
alter table public.fallas enable row level security;
alter table public.actas enable row level security;
alter table public.accesos enable row level security;
alter table public.prestamos enable row level security;
alter table public.bienes_inventario enable row level security;
alter table public.notificaciones enable row level security;
alter table public.dispositivos enable row level security;

-- Perfiles: cada quien ve el suyo; tecnicos ven todos; el rol solo lo cambia un admin.
create policy "ver perfil" on public.perfiles for select to authenticated
  using (id = auth.uid() or public.es_tecnico());
create policy "editar mi perfil" on public.perfiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and rol = public.rol_actual());
create policy "admin gestiona perfiles" on public.perfiles for update to authenticated
  using (public.rol_actual() = 'admin')
  with check (public.rol_actual() = 'admin');

-- Catalogo: todos leen, solo tecnicos escriben.
create policy "leer laboratorios" on public.laboratorios for select to authenticated
  using (true);
create policy "gestionar laboratorios" on public.laboratorios for all to authenticated
  using (public.es_tecnico()) with check (public.es_tecnico());
create policy "leer horarios" on public.horarios for select to authenticated
  using (true);
create policy "leer horarios sin sesion" on public.horarios for select to anon
  using (true);
create policy "gestionar horarios" on public.horarios for all to authenticated
  using (public.es_tecnico()) with check (public.es_tecnico());

-- Reservas: docentes reservan clase/examen; estudiantes solo solicitudes especiales.
create policy "ver reservas" on public.reservas for select to authenticated
  using (docente_id = auth.uid() or public.es_tecnico());
create policy "crear reserva" on public.reservas for insert to authenticated
  with check (
    docente_id = auth.uid()
    and estado = 'pendiente'
    and (
      (public.rol_actual() = 'docente' and tipo in ('clase','examen'))
      or (public.rol_actual() = 'estudiante' and tipo = 'especial')
    )
  );
create policy "tecnico responde reservas" on public.reservas for update to authenticated
  using (public.es_tecnico()) with check (public.es_tecnico());
create policy "docente cancela su reserva" on public.reservas for update to authenticated
  using (docente_id = auth.uid() and estado = 'pendiente')
  with check (docente_id = auth.uid() and estado in ('pendiente','cancelada'));

-- Solicitudes de material.
create policy "ver material" on public.solicitudes_material for select to authenticated
  using (docente_id = auth.uid() or public.es_tecnico());
create policy "pedir material" on public.solicitudes_material for insert to authenticated
  with check (
    docente_id = auth.uid()
    and estado = 'pendiente'
    and public.rol_actual() = 'docente'
  );
create policy "tecnico responde material" on public.solicitudes_material for update to authenticated
  using (public.es_tecnico()) with check (public.es_tecnico());

-- Fallas.
create policy "ver fallas" on public.fallas for select to authenticated
  using (reportado_por = auth.uid() or public.es_tecnico());
create policy "reportar falla" on public.fallas for insert to authenticated
  with check (
    reportado_por = auth.uid()
    and estado = 'abierta'
    and public.rol_actual() in ('docente','estudiante')
  );
create policy "tecnico atiende fallas" on public.fallas for update to authenticated
  using (public.es_tecnico()) with check (public.es_tecnico());
create policy "tecnico registra mantenimiento" on public.fallas for insert to authenticated
  with check (public.es_tecnico());

-- Actas.
create policy "ver actas" on public.actas for select to authenticated
  using (estudiante_id = auth.uid() or public.es_tecnico());
create policy "firmar acta" on public.actas for insert to authenticated
  with check (estudiante_id = auth.uid() and public.rol_actual() = 'estudiante');

-- Accesos.
create policy "ver accesos" on public.accesos for select to authenticated
  using (docente_id = auth.uid() or public.es_tecnico());
create policy "registrar acceso" on public.accesos for insert to authenticated
  with check (docente_id = auth.uid() and public.rol_actual() = 'docente');

-- Prestamos: solo tecnicos.
create policy "tecnico ve prestamos" on public.prestamos for select to authenticated
  using (public.es_tecnico());
create policy "tecnico crea prestamos" on public.prestamos for insert to authenticated
  with check (public.es_tecnico() and registrado_por = auth.uid());
create policy "tecnico actualiza prestamos" on public.prestamos for update to authenticated
  using (public.es_tecnico()) with check (public.es_tecnico());

-- Inventario: lectura general; docentes/tecnicos ven lo marcado para laboratorio.
create policy "Inventario visible para usuarios autenticados"
  on public.bienes_inventario for select to authenticated
  using (true);
create policy "docente lee inventario de laboratorio"
  on public.bienes_inventario for select to authenticated
  using (
    en_laboratorio = true
    and public.rol_actual() in ('docente','tecnico','admin')
  );

-- Notificaciones: solo las propias; la app puede marcarlas leidas, no crearlas.
create policy "ver mis avisos" on public.notificaciones for select to authenticated
  using (usuario_id = auth.uid());
create policy "marcar mis avisos" on public.notificaciones for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

-- Dispositivos.
create policy "mis dispositivos" on public.dispositivos for all to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

-- Avisos en tiempo real cuando la app esta abierta.
alter publication supabase_realtime add table public.notificaciones;

-- =====================================================================
-- STORAGE: bucket privado para las firmas
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('firmas', 'firmas', false)
on conflict (id) do nothing;

create policy "subir mi firma" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'firmas'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "ver firmas" on storage.objects for select to authenticated
  using (
    bucket_id = 'firmas'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.es_tecnico()
    )
  );

-- =====================================================================
-- PENDIENTES / VERIFICAR CONTRA SUPABASE
-- =====================================================================

-- Push notifications (Bloque F): trigger/función sin secretos en repo.
-- La Edge Function enviar-push valida el header x-push-secret.
-- El valor real del secreto se guarda en Vault (nombre: push_webhook_secret).
-- Ver SQL de operación del Bloque F (no ejecutar contra Supabase desde aquí).
create or replace function public.enviar_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select decrypted_secret
    into v_secret
  from vault.decrypted_secrets
  where name = 'push_webhook_secret'
  limit 1;

  perform net.http_post(
    url := 'https://rujgavkbzplnkswrueck.supabase.co/functions/v1/enviar-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', v_secret
    ),
    body := jsonb_build_object('record', to_jsonb(new))
  );

  return new;
end;
$$;

-- =====================================================================
-- DESPUES DE CREAR EL PRIMER USUARIO, vuelvelo administrador
-- (cambia el correo):
--   update public.perfiles set rol = 'admin'
--   where id = (select id from auth.users where email = 'tu_correo@uleam.edu.ec');
-- =====================================================================
