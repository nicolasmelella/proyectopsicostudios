-- =====================================================================
-- 30 · Fijo reservado sin pagar (con fecha límite)
-- Desde el panel se puede guardar un fijo sin el pago: el horario queda
-- ocupado y se anota hasta qué día tiene que pagar. Si no paga, aparece en
-- Pendientes para cobrar, darle más tiempo o liberar el horario (nada se
-- libera solo). Cuando el primer mes queda pago, la fecha se borra sola.
-- (Todavía NO aplicado en producción.)
-- =====================================================================
alter table public.fijos add column if not exists pagar_hasta date;

create or replace function public.fijo_pagar_hasta(p_fijo_id bigint, p_fecha date)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_equipo();
  update public.fijos set pagar_hasta = p_fecha where id = p_fijo_id and estado = 'activo';
  if not found then raise exception 'NO_ENCONTRADO' using hint = 'No existe ese fijo activo'; end if;
end $$;
revoke all on function public.fijo_pagar_hasta(bigint, date) from public, anon;
grant execute on function public.fijo_pagar_hasta(bigint, date) to authenticated;

-- Al cargar un pago del fijo: si ya cubre el mes en que empieza, deja de estar "sin pagar"
create or replace function public.limpiar_pagar_hasta()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  f public.fijos;
  v_debe integer;
  v_pagado integer;
begin
  if new.fijo_id is null or new.periodo is null then return new; end if;
  select * into f from public.fijos where id = new.fijo_id;
  if f.pagar_hasta is null then return new; end if;
  select f.precio_semanal * count(*) into v_debe
    from generate_series(greatest(f.desde, (new.periodo || '-01')::date),
                         ((new.periodo || '-01')::date + interval '1 month' - interval '1 day')::date, interval '1 day') d
   where extract(isodow from d)::smallint = f.dia_semana
     and not exists (select 1 from public.fijo_excepciones e where e.fijo_id = f.id and e.fecha = d::date);
  select coalesce(sum(monto), 0) into v_pagado from public.pagos where fijo_id = f.id and periodo = new.periodo and not anulado;
  if v_pagado >= coalesce(v_debe, 0) then update public.fijos set pagar_hasta = null where id = f.id; end if;
  return new;
end $$;

drop trigger if exists pagos_limpiar_pagar_hasta on public.pagos;
create trigger pagos_limpiar_pagar_hasta after insert on public.pagos
  for each row execute function public.limpiar_pagar_hasta();
