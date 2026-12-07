-- Pruebas de 29_feriados.sql: días sin cobro para los fijos (24, 25, 31, 1/1).
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
select pg_temp.ok(to_regprocedure('public.marcar_dia_sin_cobro(date, text, boolean)') is null, 'antes: no había forma de que los fijos no paguen una fecha especial');
\ir ../supabase/29_feriados.sql
\set QUIET 1
\o /dev/null
create or replace function pg_temp.jueves_sc(n integer) returns date language sql as $$
  select (date_trunc('week', public.hoy_ar() + 7 * n))::date + 3 $$;
set role authenticated;
select set_config('request.jwt.claim.sub', :'id_equipo', false);
select public.cargar_fijo('Fija Fiestas', '1179440001', 4::smallint, 4::smallint, array[8]::smallint[], pg_temp.jueves_sc(9)) as fj \gset
select pg_temp.jueves_sc(10) as dia \gset
select to_char(:'dia'::date, 'YYYY-MM') as mes \gset
select (public.panel_cuenta_fijo(:fj, :'mes')->>'semanas')::int as sem_antes \gset

-- Fecha especial sin cobro, sin cerrar el consultorio
select public.marcar_dia_sin_cobro(:'dia', 'Navidad', false) as r1 \gset
select pg_temp.ok((:'r1'::jsonb->>'fijos')::int >= 1, 'el fijo de ese día no paga esa semana');
select pg_temp.ok((public.panel_cuenta_fijo(:fj, :'mes')->>'semanas')::int = :sem_antes - 1, 'la cuenta del mes se descuenta sola');
select pg_temp.ok((select estado = 'activo' from public.fijos where id = :fj), 'y sigue siendo fijo');
select pg_temp.ok(not exists (select 1 from public.ocupaciones where fijo_id = :fj and fecha = :'dia'), 'ese día su horario queda libre');
select pg_temp.ok(not exists (select 1 from public.bloqueos where fecha = :'dia'), 'sin cerrar: el consultorio no se bloquea');
select pg_temp.espera_error(format($$ select public.marcar_dia_sin_cobro(%L) $$, :'dia'), 'YA_MARCADO');
select public.quitar_dia_sin_cobro(:'dia');
select pg_temp.ok((public.panel_cuenta_fijo(:fj, :'mes')->>'semanas')::int = :sem_antes
                  and exists (select 1 from public.ocupaciones where fijo_id = :fj and fecha = :'dia'), 'quitarlo vuelve todo como estaba');

-- Fecha especial con el consultorio cerrado
select public.marcar_dia_sin_cobro(:'dia', 'Navidad', true);
select pg_temp.ok((select count(*) > 0 from public.ocupaciones o join public.bloqueos b on b.id = o.bloqueo_id where o.fecha = :'dia' and b.motivo = 'Sin cobro: Navidad'),
                  'cerrado: el día queda bloqueado para reservar');
select pg_temp.ok((select json_array_length(public.dias_sin_cobro()) >= 1), 'el panel lista los días sin cobro');
select public.quitar_dia_sin_cobro(:'dia');
select pg_temp.ok(not exists (select 1 from public.bloqueos where fecha = :'dia' and motivo like 'Sin cobro%'), 'quitarlo saca el bloqueo');
reset role;
set role anon;
select pg_temp.espera_error(format($$ select public.marcar_dia_sin_cobro(%L) $$, :'dia'), 'permission denied');
reset role;
\o
\echo 'PRUEBAS DE DIAS SIN COBRO PASARON'
