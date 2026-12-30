-- =====================================================================
-- 31 · Un fijo que se carga DESPUÉS de marcar un día sin cobro (24, 25,
-- 31, 1/1) también tiene esa semana sin cobro.
-- Antes solo la tenían los fijos que ya existían al marcar el día: uno
-- nuevo que empezaba el viernes 1/1 pagaba esa semana igual.
-- Un trigger le agrega la excepción "Sin cobro" al crear el fijo (o al
-- cambiarle el día o la fecha de inicio), antes de que ocupe la agenda.
-- =====================================================================

create or replace function public.fijo_dias_sin_cobro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado not in ('activo', 'solicitud') then return null; end if;
  insert into public.fijo_excepciones (fijo_id, fecha, motivo, creado_por)
  select new.id, d.fecha, 'Sin cobro', auth.uid()
  from (select fecha from public.bloqueos where consultorio_id is null and motivo like 'Sin cobro%'
        union select fecha from public.fijo_excepciones where motivo = 'Sin cobro') d
  where extract(isodow from d.fecha) = new.dia_semana
    and d.fecha >= new.desde and (new.hasta is null or d.fecha <= new.hasta)
  on conflict do nothing;
  return null;
end $$;
revoke execute on function public.fijo_dias_sin_cobro() from public, anon, authenticated;

drop trigger if exists fijos_dias_sin_cobro on public.fijos;
create trigger fijos_dias_sin_cobro after insert or update of dia_semana, desde, hasta, estado on public.fijos
  for each row execute function public.fijo_dias_sin_cobro();

-- Los fijos que ya se cargaron así (desde que existe "días sin cobro"): se corrigen
insert into public.fijo_excepciones (fijo_id, fecha, motivo)
select f.id, d.fecha, 'Sin cobro'
from public.fijos f
join (select fecha from public.bloqueos where consultorio_id is null and motivo like 'Sin cobro%'
      union select fecha from public.fijo_excepciones where motivo = 'Sin cobro') d
  on extract(isodow from d.fecha) = f.dia_semana and d.fecha >= f.desde and (f.hasta is null or d.fecha <= f.hasta)
where f.estado in ('activo', 'solicitud')
on conflict do nothing;
-- y esa semana deja de ocupar la agenda como fijo (el día está cerrado o sin cobro)
delete from public.ocupaciones o
using public.fijo_excepciones e
where o.fijo_id = e.fijo_id and o.fecha = e.fecha and e.motivo = 'Sin cobro';
