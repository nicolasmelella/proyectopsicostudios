-- Pruebas de 28_modificar_fijo.sql: corregir un fijo sin borrarlo.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
select pg_temp.ok(to_regprocedure('public.modificar_fijo(bigint, smallint, smallint[], date)') is null, 'antes: un fijo mal cargado había que borrarlo y hacerlo de nuevo');
\ir ../supabase/28_modificar_fijo.sql
\set QUIET 1
\o /dev/null
create or replace function pg_temp.lunes_mf(n integer) returns date language sql as $$
  select (date_trunc('week', public.hoy_ar() + 7 * n))::date $$;
set role authenticated;
select set_config('request.jwt.claim.sub', :'id_equipo', false);
-- Se carga mal: lunes 9 en el consultorio 1 (era martes 10 y 11 en el consultorio 2)
select public.cargar_fijo('Mal Cargado', '1179550001', 1::smallint, 1::smallint, array[9]::smallint[], pg_temp.lunes_mf(11)) as mf \gset
select pg_temp.ok((select count(*) > 0 from public.ocupaciones where fijo_id = :mf and consultorio_id = 1 and hora = 9), 'el fijo mal cargado ocupa el lunes 9 en el consultorio 1');
select public.modificar_fijo(:mf, 2::smallint, array[11, 10]::smallint[], pg_temp.lunes_mf(11) + 1);
select pg_temp.ok((select dia_semana = 2 and horas = array[10, 11]::smallint[] and consultorio_id = 2 from public.fijos where id = :mf), 'se corrige el día, las horas y el consultorio');
select pg_temp.ok(not exists (select 1 from public.ocupaciones where fijo_id = :mf and consultorio_id = 1), 'el horario equivocado queda libre');
select pg_temp.ok((select count(*) > 0 and bool_and(extract(isodow from fecha) = 2 and hora in (10, 11) and consultorio_id = 2) from public.ocupaciones where fijo_id = :mf),
                  'y ocupa el horario correcto todas las semanas');
select pg_temp.ok((select precio_semanal = public.precio_hora('fijo', 10, desde) + public.precio_hora('fijo', 11, desde) from public.fijos where id = :mf), 'el precio semanal se recalcula');
-- Si el horario nuevo está ocupado, no cambia nada
select public.cargar_fijo('Ya Ocupa', '1179550002', 3::smallint, 3::smallint, array[9]::smallint[], pg_temp.lunes_mf(11) + 2) as otro \gset
select pg_temp.espera_error(format($$ select public.modificar_fijo(%s, 3::smallint, array[9]::smallint[], %L) $$, :mf, pg_temp.lunes_mf(11) + 2), 'SIN_LUGAR');
select pg_temp.ok((select dia_semana = 2 and consultorio_id = 2 from public.fijos where id = :mf)
                  and (select count(*) > 0 from public.ocupaciones where fijo_id = :mf and consultorio_id = 2), 'si choca con otro, el fijo queda como estaba');
reset role;
set role anon;
select pg_temp.espera_error(format($$ select public.modificar_fijo(%s, 2::smallint, array[10]::smallint[], %L) $$, :mf, pg_temp.lunes_mf(11) + 1), 'permission denied');
reset role;
\o
\echo 'PRUEBAS DE MODIFICAR FIJO PASARON'
