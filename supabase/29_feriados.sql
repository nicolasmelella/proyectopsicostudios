-- =====================================================================
-- 29 · Días sin cobro para los fijos (fechas especiales: 24, 25, 31, 1/1)
-- Los feriados comunes se cobran igual (el que tiene llave viene igual):
-- para esos no se hace nada. Para una fecha especial:
--   * a cada fijo que viene ese día se le saca esa semana (no la paga:
--     la cuenta del mes se descuenta sola) y sigue siendo fijo;
--   * opcional: el consultorio cierra ese día y nadie puede reservar.
-- Quitar el día sin cobro deshace todo.
-- =====================================================================

create or replace function public.marcar_dia_sin_cobro(p_fecha date, p_motivo text default null, p_cerrar boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_bloqueo bigint;
  v_fijos integer := 0;
  f record;
begin
  perform public.exigir_equipo();
  if p_fecha is null then raise exception 'FALTA_FECHA' using hint = 'Elegí el día'; end if;
  if extract(isodow from p_fecha) = 7 then raise exception 'DOMINGO' using hint = 'Los domingos ya está cerrado'; end if;
  if exists (select 1 from public.fijo_excepciones where fecha = p_fecha and motivo = 'Sin cobro')
     or exists (select 1 from public.bloqueos where fecha = p_fecha and consultorio_id is null and motivo like 'Sin cobro%') then
    raise exception 'YA_MARCADO' using hint = format('El %s ya está marcado sin cobro', to_char(p_fecha, 'DD/MM'));
  end if;
  -- Los fijos de ese día no pagan esa semana
  for f in select id from public.fijos
           where estado in ('activo', 'solicitud') and dia_semana = extract(isodow from p_fecha)
             and desde <= p_fecha and (hasta is null or hasta >= p_fecha) loop
    insert into public.fijo_excepciones (fijo_id, fecha, motivo, creado_por)
    values (f.id, p_fecha, 'Sin cobro', auth.uid()) on conflict do nothing;
    if found then v_fijos := v_fijos + 1; end if;
    delete from public.ocupaciones where fijo_id = f.id and fecha = p_fecha;
  end loop;
  -- Si el consultorio cierra, el día queda bloqueado (lo reservado suelto no se toca)
  if p_cerrar then
    insert into public.bloqueos (consultorio_id, fecha, hora_desde, hora_hasta, motivo, creado_por)
    values (null, p_fecha, public.cfg('hora_apertura'), public.cfg('hora_cierre'),
            'Sin cobro' || coalesce(': ' || nullif(trim(p_motivo), ''), ''), auth.uid())
    returning id into v_bloqueo;
    insert into public.ocupaciones (consultorio_id, fecha, hora, bloqueo_id)
    select c.id, p_fecha, h, v_bloqueo
    from public.consultorios c cross join generate_series(public.cfg('hora_apertura'), public.cfg('hora_cierre') - 1) h
    where c.activo
    on conflict do nothing;
  end if;
  return jsonb_build_object('fijos', v_fijos, 'cerrado', p_cerrar,
    'reservas_sueltas', (select count(*) from public.reservas where fecha = p_fecha and estado in ('pendiente', 'confirmada')));
end $$;

create or replace function public.quitar_dia_sin_cobro(p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare
  f record;
  v_habia boolean;
begin
  perform public.exigir_equipo();
  delete from public.bloqueos where fecha = p_fecha and consultorio_id is null and motivo like 'Sin cobro%';
  v_habia := found;
  for f in select x.id, x.consultorio_id, x.horas from public.fijos x
           join public.fijo_excepciones e on e.fijo_id = x.id and e.fecha = p_fecha and e.motivo = 'Sin cobro' loop
    v_habia := true;
    delete from public.fijo_excepciones where fijo_id = f.id and fecha = p_fecha;
    insert into public.ocupaciones (consultorio_id, fecha, hora, fijo_id)
    select f.consultorio_id, p_fecha, h, f.id from unnest(f.horas) h
    on conflict do nothing;
  end loop;
  if not v_habia then raise exception 'NO_ENCONTRADO' using hint = 'Ese día no estaba marcado sin cobro'; end if;
end $$;

-- Días sin cobro cargados (para el panel)
create or replace function public.dias_sin_cobro() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_equipo();
  return coalesce((select json_agg(x order by x.fecha) from (
      select d.fecha,
             (select b.motivo from public.bloqueos b where b.fecha = d.fecha and b.consultorio_id is null and b.motivo like 'Sin cobro%' limit 1) as cierre,
             (select count(*) from public.fijo_excepciones e where e.fecha = d.fecha and e.motivo = 'Sin cobro') as fijos
      from (select fecha from public.fijo_excepciones where motivo = 'Sin cobro'
            union select fecha from public.bloqueos where consultorio_id is null and motivo like 'Sin cobro%') d
      where d.fecha >= public.hoy_ar() - 31) x), '[]'::json);
end $$;

revoke execute on function public.marcar_dia_sin_cobro(date, text, boolean) from public, anon;
revoke execute on function public.quitar_dia_sin_cobro(date) from public, anon;
revoke execute on function public.dias_sin_cobro() from public, anon;
grant execute on function public.marcar_dia_sin_cobro(date, text, boolean) to authenticated;
grant execute on function public.quitar_dia_sin_cobro(date) to authenticated;
grant execute on function public.dias_sin_cobro() to authenticated;
