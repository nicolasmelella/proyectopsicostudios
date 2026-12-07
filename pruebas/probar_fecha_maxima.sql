-- Pruebas de 26_hasta_fin_de_mes.sql: se reserva hasta fin del mes que viene.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
select pg_temp.ok(public.fecha_maxima_reserva() = (public.hoy_ar() + interval '2 months')::date,
                  'antes: hasta la misma fecha dos meses después');
\ir ../supabase/26_hasta_fin_de_mes.sql
\set QUIET 1
\o /dev/null
select pg_temp.ok(public.fecha_maxima_reserva() = (date_trunc('month', public.hoy_ar()) + interval '2 months - 1 day')::date,
                  'ahora: hasta el último día del mes que viene');
select pg_temp.ok(extract(month from public.fecha_maxima_reserva() + 1) <> extract(month from public.fecha_maxima_reserva()),
                  'el último día que se puede reservar es fin de mes');
-- Se puede pedir el último día hábil del mes que viene y no el día siguiente
select case when extract(isodow from public.fecha_maxima_reserva()) = 7 then public.fecha_maxima_reserva() - 1 else public.fecha_maxima_reserva() end as ultimo \gset
create temp table fm_ok as select public.crear_pedido('Fede Finmes', '1179770001', 'Psicólogo', 'fede.finmes@prueba.com',
  jsonb_build_array(jsonb_build_object('fecha', :'ultimo', 'horas', jsonb_build_array(8), 'consultorio', 6))) as j;
select pg_temp.ok((select (j->>'pedido') is not null from fm_ok), 'se puede reservar el último día del mes que viene');
select pg_temp.espera_error($$ select public.crear_pedido('Gabi Lejos', '1179770002', 'Psicóloga', 'gabi.lejos@prueba.com',
  jsonb_build_array(jsonb_build_object('fecha', case when extract(isodow from public.fecha_maxima_reserva() + 1) = 7 then public.fecha_maxima_reserva() + 2 else public.fecha_maxima_reserva() + 1 end, 'horas', jsonb_build_array(8), 'consultorio', 6))) $$, 'FECHA_LEJANA');
select pg_temp.ok(public.cfg('dias_reserva_maximo') >= 62, 'el tope en días cubre dos meses largos');
\o
\echo 'PRUEBAS DE FECHA MÁXIMA PASARON'
