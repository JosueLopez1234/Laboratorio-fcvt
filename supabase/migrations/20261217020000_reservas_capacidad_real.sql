-- =========================================================
-- MIGRACIÓN: capacidad real de laboratorio en reservas
-- Archivo nuevo (NO ejecutado). Fase 2 / ajuste de BD.
--
-- Objetivo:
-- - Eliminar el CHECK fijo reservas_estudiantes_check (1..40).
-- - Validar estudiantes contra la capacidad real del laboratorio.
-- - No romper aprobaciones/rechazos de reservas antiguas.
-- - Sin SECURITY DEFINER (no es necesario).
--
-- Verificación previa del nombre real del CHECK (pg_constraint):
--   SELECT c.conname, pg_get_constraintdef(c.oid)
--   FROM pg_constraint c
--   JOIN pg_class t ON t.oid = c.conrelid
--   JOIN pg_namespace n ON n.oid = t.relnamespace
--   WHERE n.nspname = 'public'
--     AND t.relname = 'reservas'
--     AND c.contype = 'c'
--     AND pg_get_constraintdef(c.oid) ILIKE '%estudiantes%';
-- =========================================================

-- 1) Elimina el CHECK real de estudiantes (verificado por pg_constraint).
--    Se busca por tabla + definición que referencia "estudiantes" para no
--    depender de un nombre hardcodeado y para confirmar el nombre real.
do $$
declare
  v_conname text;
  v_def     text;
begin
  select c.conname, pg_get_constraintdef(c.oid)
    into v_conname, v_def
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'reservas'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%estudiantes%'
  limit 1;

  if v_conname is null then
    raise notice 'reservas: no se encontró CHECK de estudiantes (puede haberse eliminado antes).';
  else
    raise notice 'reservas: eliminando CHECK % (%).', v_conname, v_def;
    execute format('alter table public.reservas drop constraint %I', v_conname);
  end if;
end;
$$;

-- 2) Validación de capacidad real por laboratorio.
--    - BEFORE INSERT: valida siempre.
--    - BEFORE UPDATE OF estudiantes, laboratorio_id: valida solo cuando cambian
--      esos campos. Esto evita que falle al aprobar/rechazar reservas antiguas
--      (updates de estado/aprobado_por/fecha_resolucion no disparan el trigger).
--    - SECURITY INVOKER (por defecto): no usa SECURITY DEFINER porque solo lee
--      public.laboratorios, tabla con lectura permitida a usuarios autenticados.
create or replace function public.validar_capacidad_reserva()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_capacidad integer;
begin
  select l.capacidad
    into v_capacidad
  from public.laboratorios l
  where l.id = new.laboratorio_id;

  if not found then
    raise exception 'Laboratorio "%" no existe.', new.laboratorio_id;
  end if;

  if new.estudiantes < 1 or new.estudiantes > v_capacidad then
    raise exception
      'La cantidad de personas (%) debe estar entre 1 y la capacidad del laboratorio % (%).',
      new.estudiantes, new.laboratorio_id, v_capacidad;
  end if;

  return new;
end;
$$;

drop trigger if exists validar_capacidad_reserva on public.reservas;
create trigger validar_capacidad_reserva
before insert or update of estudiantes, laboratorio_id
on public.reservas
for each row
execute function public.validar_capacidad_reserva();

-- Nota: no se modifica ningún dato existente. Las reservas antiguas que excedan
-- la capacidad actual permanecen como están; solo se validan inserciones nuevas
-- y actualizaciones que cambien estudiantes o laboratorio_id.
