-- =====================================================================
-- 27 · Caja del mes: quién cobró, gastos y quién los pagó
-- * Gastos del consultorio (luz, agua, limpieza, marketing…) con quién
--   los pagó (Silvia, Nico… la misma lista de "quienes_cobran").
-- * Cobros sin asignar: se pueden asignar (o corregir) después.
-- * Al aceptar un comprobante se puede marcar a quién le llegó.
-- * caja_del_mes: todo junto para la pestaña "Caja" del panel.
-- Se puede correr las veces que haga falta.
-- =====================================================================

create table if not exists public.gastos (
  id bigint generated always as identity primary key,
  fecha date not null,
  concepto text not null check (length(trim(concepto)) between 1 and 80),
  importe integer not null check (importe > 0),
  pagado_por text not null,
  nota text check (nota is null or length(nota) <= 500),
  anulado boolean not null default false,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now()
);
create index if not exists gastos_fecha_idx on public.gastos (fecha);

alter table public.gastos enable row level security;
drop policy if exists "equipo lee gastos" on public.gastos;
create policy "equipo lee gastos" on public.gastos for select to authenticated using (public.es_equipo());
revoke all on public.gastos from anon, authenticated;
grant select on public.gastos to authenticated;      -- se escribe solo con las funciones de abajo

drop trigger if exists historial_gastos on public.gastos;
create trigger historial_gastos after insert or update or delete on public.gastos
  for each row execute function public.registrar_historial();

-- Nombre tal cual está en la lista de quienes cobran (o error)
create or replace function public.cobrador_valido(p_nombre text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  select trim(x) into v
  from unnest(string_to_array(public.cfg_texto('quienes_cobran'), ',')) x
  where lower(trim(x)) = lower(trim(coalesce(p_nombre, ''))) and trim(x) <> ''
  limit 1;
  if v is null then raise exception 'COBRADOR_INVALIDO' using hint = 'Elegí quién fue (de la lista de Precios y ajustes)'; end if;
  return v;
end $$;

create or replace function public.cargar_gasto(p_fecha date, p_concepto text, p_importe integer, p_pagado_por text, p_nota text default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public.exigir_equipo();
  if p_fecha is null then raise exception 'FALTA_FECHA' using hint = 'Poné la fecha del gasto'; end if;
  if length(trim(coalesce(p_concepto, ''))) = 0 then raise exception 'FALTA_CONCEPTO' using hint = 'Escribí el concepto'; end if;
  if coalesce(p_importe, 0) <= 0 then raise exception 'MONTO_INVALIDO' using hint = 'El importe tiene que ser mayor a cero'; end if;
  insert into public.gastos (fecha, concepto, importe, pagado_por, nota)
  values (p_fecha, left(trim(p_concepto), 80), p_importe, public.cobrador_valido(p_pagado_por), nullif(left(trim(coalesce(p_nota, '')), 500), ''))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.anular_gasto(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_equipo();
  update public.gastos set anulado = true where id = p_id and not anulado;
  if not found then raise exception 'NO_ENCONTRADO' using hint = 'Ese gasto ya no está'; end if;
end $$;

-- Asignar (o corregir) a quién le pagaron un cobro ya cargado
create or replace function public.asignar_cobro(p_pago_id bigint, p_recibio text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_equipo();
  update public.pagos set recibio = public.cobrador_valido(p_recibio) where id = p_pago_id and not anulado;
  if not found then raise exception 'NO_ENCONTRADO' using hint = 'Ese pago ya no está'; end if;
end $$;

-- Al aceptar un comprobante: marca a quién le llegó la plata de ese pedido (lo que todavía no lo tiene)
create or replace function public.marcar_quien_recibio_pedido(p_recibio text, p_pedido_id bigint) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.exigir_equipo();
  update public.pagos set recibio = public.cobrador_valido(p_recibio)
  where not anulado and recibio is null
    and (reserva_id in (select id from public.reservas where pedido_id = p_pedido_id)
         or fijo_id in (select id from public.fijos where pedido_id = p_pedido_id));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Todo el mes junto: cobros por persona, cobros sin asignar y gastos
create or replace function public.caja_del_mes(p_periodo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_ini date;
  v_fin date;
begin
  perform public.exigir_equipo();
  if p_periodo is null or p_periodo !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'FALTA_PERIODO' using hint = 'El mes tiene que ser del tipo AAAA-MM';
  end if;
  v_ini := to_date(p_periodo || '-01', 'YYYY-MM-DD');
  v_fin := (v_ini + interval '1 month - 1 day')::date;
  return (
    with pg as (
      select p.*, coalesce(pr1.nombre, pr2.nombre) as nombre
      from public.pagos p
      left join public.reservas r on r.id = p.reserva_id
      left join public.profesionales pr1 on pr1.id = r.profesional_id
      left join public.fijos f on f.id = p.fijo_id
      left join public.profesionales pr2 on pr2.id = f.profesional_id
      where not p.anulado and p.pagado_en::date between v_ini and v_fin),
    gs as (select * from public.gastos where not anulado and fecha between v_ini and v_fin)
    select jsonb_build_object(
      'periodo', p_periodo,
      'quienes', coalesce((select jsonb_agg(trim(x)) from unnest(string_to_array(public.cfg_texto('quienes_cobran'), ',')) x where trim(x) <> ''), '[]'),
      'total_cobrado', (select coalesce(sum(monto), 0) from pg),
      'total_gastos', (select coalesce(sum(importe), 0) from gs),
      'cobros_por_persona', coalesce((select jsonb_agg(jsonb_build_object('persona', recibio, 'monto', m, 'n', n) order by m desc)
                                      from (select recibio, sum(monto) m, count(*) n from pg where recibio is not null group by 1) x), '[]'),
      'gastos_por_persona', coalesce((select jsonb_agg(jsonb_build_object('persona', pagado_por, 'monto', m) order by m desc)
                                      from (select pagado_por, sum(importe) m from gs group by 1) x), '[]'),
      'sin_asignar', coalesce((select jsonb_agg(jsonb_build_object('pago_id', id, 'fecha', pagado_en::date, 'monto', monto, 'medio', medio,
                                                                   'nombre', nombre, 'fijo', fijo_id is not null) order by pagado_en, id)
                               from pg where recibio is null), '[]'),
      'gastos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'fecha', fecha, 'concepto', concepto, 'importe', importe,
                                                              'pagado_por', pagado_por, 'nota', nota) order by fecha, id) from gs), '[]'),
      'conceptos', coalesce((select jsonb_agg(c order by c) from (select distinct concepto c from public.gastos where not anulado) x), '[]')
    ));
end $$;

revoke execute on function public.cobrador_valido(text) from public, anon, authenticated;
revoke execute on function public.cargar_gasto(date, text, integer, text, text) from public, anon;
revoke execute on function public.anular_gasto(bigint) from public, anon;
revoke execute on function public.asignar_cobro(bigint, text) from public, anon;
revoke execute on function public.marcar_quien_recibio_pedido(text, bigint) from public, anon;
revoke execute on function public.caja_del_mes(text) from public, anon;
grant execute on function public.cargar_gasto(date, text, integer, text, text) to authenticated;
grant execute on function public.anular_gasto(bigint) to authenticated;
grant execute on function public.asignar_cobro(bigint, text) to authenticated;
grant execute on function public.marcar_quien_recibio_pedido(text, bigint) to authenticated;
grant execute on function public.caja_del_mes(text) to authenticated;

-- ---------------------------------------------------------------------
-- Fijos: el cobro del mes de un profesional (aunque pague en partes)
-- Reparte el monto entre sus fijos del mes y deja asentado a quién le pagaron.
-- ---------------------------------------------------------------------
insert into public.config (clave, valor, descripcion)
values ('dia_limite_pago_fijo', '10', 'Hasta qué día del mes se paga el horario fijo (después figura atrasado)')
on conflict (clave) do nothing;

create or replace function public.registrar_cobro_fijos(p_profesional_id bigint, p_periodo text, p_monto integer, p_medio text, p_recibio text)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_quien text;
  v_resto integer := p_monto;
  v_parte integer;
  v_falta integer;
  v_pago bigint;
  v_n integer := 0;
  f record;
begin
  perform public.exigir_equipo();
  v_quien := public.cobrador_valido(p_recibio);
  if coalesce(p_monto, 0) <= 0 then raise exception 'MONTO_INVALIDO' using hint = 'El monto tiene que ser mayor a cero'; end if;
  for f in select id from public.fijos
           where profesional_id = p_profesional_id and estado in ('activo', 'baja') order by dia_semana, id loop
    exit when v_resto <= 0;
    if (public.cuenta_fijo_mes(f.id, p_periodo)->>'semanas')::integer = 0 then continue; end if;
    v_falta := (public.cuenta_fijo_mes(f.id, p_periodo)->>'falta')::integer;
    continue when v_falta <= 0;
    v_parte := least(v_resto, v_falta);
    v_pago := public.registrar_pago(v_parte, coalesce(p_medio, 'transferencia'), null, f.id, p_periodo);
    update public.pagos set recibio = v_quien where id = v_pago;
    v_resto := v_resto - v_parte;
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'YA_PAGO' using hint = format('No le queda nada por pagar de %s', p_periodo); end if;
  if v_resto > 0 then
    raise exception 'PAGO_EXCEDE' using hint = format('Se están cargando $%s de más para %s', v_resto, p_periodo);
  end if;
  return v_n;
end $$;
revoke execute on function public.registrar_cobro_fijos(bigint, text, integer, text, text) from public, anon;
grant execute on function public.registrar_cobro_fijos(bigint, text, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Lo del mes: facturado (lo que se usa/reserva) contra lo cobrado (lo que
-- el equipo marcó como pagado). Así el panel no muestra un número inflado.
-- ---------------------------------------------------------------------
create or replace function public.facturado_del_mes(p_periodo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_ini date;
  v_fin date;
begin
  perform public.exigir_equipo();
  if p_periodo is null or p_periodo !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'FALTA_PERIODO' using hint = 'El mes tiene que ser del tipo AAAA-MM';
  end if;
  v_ini := to_date(p_periodo || '-01', 'YYYY-MM-DD');
  v_fin := (v_ini + interval '1 month - 1 day')::date;
  return (
    with rs as (select id, precio_total from public.reservas
                where fecha between v_ini and v_fin and estado in ('pendiente', 'confirmada')),
    fs as (select id, public.cuenta_fijo_mes(id, p_periodo) as c from public.fijos
           where estado in ('activo', 'baja') and desde <= v_fin and (hasta is null or hasta >= v_ini))
    select jsonb_build_object(
      'horas_facturado', (select coalesce(sum(precio_total), 0) from rs),
      'horas_cobrado', (select coalesce(sum(monto), 0) from public.pagos where not anulado and reserva_id in (select id from rs)),
      'fijos_facturado', (select coalesce(sum((c->>'debe')::int), 0) from fs),
      'fijos_cobrado', (select coalesce(sum((c->>'pagado')::int), 0) from fs)));
end $$;
revoke execute on function public.facturado_del_mes(text) from public, anon;
grant execute on function public.facturado_del_mes(text) to authenticated;
