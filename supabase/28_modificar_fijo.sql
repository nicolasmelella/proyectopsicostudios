-- =====================================================================
-- 28 · Corregir un horario fijo sin borrarlo
-- Cambia consultorio, día (con el primer día) y horas de un fijo activo.
-- Libera lo que ocupaba desde hoy y lo vuelve a ocupar con los datos
-- nuevos; si algún horario nuevo está ocupado, no cambia nada.
-- Los pagos ya cargados quedan como están.
-- =====================================================================
create or replace function public.modificar_fijo(p_fijo_id bigint, p_consultorio smallint, p_horas smallint[], p_desde date)
returns void
language plpgsql security definer set search_path = public as $$
declare
  f public.fijos;
  v_horas smallint[];
  v_dia smallint;
  v_semanal integer;
begin
  perform public.exigir_equipo();
  select * into f from public.fijos where id = p_fijo_id for update;
  if not found then raise exception 'NO_ENCONTRADO' using hint = 'No existe ese fijo'; end if;
  if f.estado not in ('activo', 'solicitud') then
    raise exception 'FIJO_NO_VIGENTE' using hint = 'Solo se puede corregir un fijo activo';
  end if;
  if p_desde is null then raise exception 'FALTA_FECHA' using hint = 'Elegí el primer día'; end if;
  if not exists (select 1 from public.consultorios where id = p_consultorio and activo) then
    raise exception 'NO_ENCONTRADO' using hint = 'Elegí un consultorio';
  end if;
  v_horas := array(select x from unnest(p_horas) x order by x);
  perform public.validar_horas(p_desde, v_horas, true);
  v_dia := extract(isodow from p_desde)::smallint;
  select sum(public.precio_hora('fijo', h, p_desde)) into v_semanal from unnest(v_horas) h;

  delete from public.ocupaciones where fijo_id = f.id and fecha >= public.hoy_ar();
  if v_dia <> f.dia_semana then
    delete from public.fijo_excepciones where fijo_id = f.id and fecha >= public.hoy_ar();
  end if;
  update public.fijos
     set consultorio_id = p_consultorio, dia_semana = v_dia, horas = v_horas, desde = p_desde, precio_semanal = v_semanal
   where id = f.id;
  perform public.ocupar_fijo(f.id, true);   -- si algo choca, error y no cambia nada
end $$;
revoke execute on function public.modificar_fijo(bigint, smallint, smallint[], date) from public, anon;
grant execute on function public.modificar_fijo(bigint, smallint, smallint[], date) to authenticated;
