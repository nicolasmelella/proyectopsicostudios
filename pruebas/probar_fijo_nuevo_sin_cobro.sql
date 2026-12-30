-- Pruebas de 31_fijo_nuevo_sin_cobro.sql: un fijo cargado después de marcar un día sin cobro tampoco paga esa semana.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\ir ../supabase/31_fijo_nuevo_sin_cobro.sql
\set QUIET 1
\o /dev/null
create or replace function pg_temp.viernes_nsc(n integer) returns date language sql as $$
  select (date_trunc('week', public.hoy_ar() + 7 * n))::date + 4 $$;
set role authenticated;
select set_config('request.jwt.claim.sub', :'id_equipo', false);
select pg_temp.viernes_nsc(10) as feriado \gset
select to_char(:'feriado'::date, 'YYYY-MM') as mes \gset
select public.marcar_dia_sin_cobro(:'feriado', 'Año nuevo', true);

-- Fijo nuevo que empieza justo el día sin cobro (como el viernes 1/1)
select public.cargar_fijo('Fija Año Nuevo', '1179440003', 2::smallint, 5::smallint, array[18]::smallint[], :'feriado') as fj \gset
select pg_temp.ok(exists (select 1 from public.fijo_excepciones where fijo_id = :fj and fecha = :'feriado' and motivo = 'Sin cobro'),
                  'se puede cargar aunque el primer día sea sin cobro, y esa semana queda sin cobro');
select pg_temp.ok(not exists (select 1 from public.ocupaciones where fijo_id = :fj and fecha = :'feriado'), 'ese día no ocupa la agenda');
select pg_temp.ok(exists (select 1 from public.ocupaciones where fijo_id = :fj and fecha = :'feriado'::date + 7), 'la semana siguiente sí');
select pg_temp.ok((public.panel_cuenta_fijo(:fj, :'mes')->>'semanas')::int
                  = (select count(*) - 1 from generate_series(:'feriado'::date, (date_trunc('month', :'feriado'::date) + interval '1 month - 1 day')::date, '7 days')),
                  'la cuenta del mes no cobra el día sin cobro');

-- Fijo de otro día de la semana: no se toca
select public.cargar_fijo('Fijo Lunes', '1179440004', 2::smallint, 1::smallint, array[17]::smallint[], :'feriado'::date + 3) as fl \gset
select pg_temp.ok(not exists (select 1 from public.fijo_excepciones where fijo_id = :fl), 'un fijo de otro día no tiene excepciones');

-- Quitar el día sin cobro también lo devuelve
select public.quitar_dia_sin_cobro(:'feriado');
select pg_temp.ok(exists (select 1 from public.ocupaciones where fijo_id = :fj and fecha = :'feriado'), 'quitar el día sin cobro le devuelve el horario');
reset role;
