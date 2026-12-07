-- Pruebas de 27_caja.sql: gastos, a quién le pagaron y la caja del mes.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
select pg_temp.ok(to_regprocedure('public.caja_del_mes(text)') is null and to_regclass('public.gastos') is null,
                  'antes: no había dónde cargar gastos ni ver la caja del mes');
\ir ../supabase/27_caja.sql
\set QUIET 1
\o /dev/null
select to_char(public.hoy_ar(), 'YYYY-MM') as mes \gset

-- Sin login no se puede
set role anon;
select pg_temp.espera_error($$ select public.cargar_gasto(public.hoy_ar(), 'Edesur', 71842, 'Silvia') $$, 'permission denied');
select pg_temp.espera_error($$ select public.caja_del_mes(to_char(public.hoy_ar(), 'YYYY-MM')) $$, 'permission denied');
reset role;

-- Un pedido con su pago (sin decir a quién le pagaron, como al aceptar un comprobante)
create or replace function pg_temp.dia_cj(n integer) returns date language sql as $$
  select case when extract(isodow from public.hoy_ar() + n) = 7 then public.hoy_ar() + n + 1 else public.hoy_ar() + n end $$;
create temp table cj_p as select (public.crear_pedido('Caja Prueba', '1179660001', 'Psicóloga', 'caja.prueba@prueba.com',
  jsonb_build_array(jsonb_build_object('fecha', pg_temp.dia_cj(3), 'horas', jsonb_build_array(20), 'consultorio', 6)))->>'pedido')::bigint as id;
select id as pc from cj_p \gset
select public.registrar_pago_pedido(:pc, (select precio_total from public.reservas where pedido_id = :pc), 'transferencia');

set role authenticated;
select set_config('request.jwt.claim.sub', :'id_equipo', false);
select public.cargar_gasto(public.hoy_ar(), 'Edesur', 71842, 'silvia') as g1 \gset
select public.cargar_gasto(public.hoy_ar(), 'Limpieza', 200000, 'Nico', 'mes completo') as g2 \gset
select pg_temp.ok((select pagado_por = 'Silvia' from public.gastos where id = :g1), 'el gasto guarda quién lo pagó, con el nombre de la lista');
select pg_temp.espera_error($$ select public.cargar_gasto(public.hoy_ar(), 'ABL', 29845, 'Pedro') $$, 'COBRADOR_INVALIDO');
select pg_temp.espera_error($$ select public.cargar_gasto(public.hoy_ar(), 'ABL', 0, 'Nico') $$, 'MONTO_INVALIDO');

select public.caja_del_mes(:'mes') as c1 \gset
select pg_temp.ok((:'c1'::jsonb->>'total_gastos')::int >= 271842, 'la caja suma los gastos del mes');
select pg_temp.ok(exists (select 1 from jsonb_array_elements(:'c1'::jsonb->'sin_asignar') x where x->>'nombre' = 'Caja Prueba'),
                  'el cobro sin "a quién le pagaron" aparece para asignar');
select public.marcar_quien_recibio_pedido('Nico', :pc) as n \gset
select pg_temp.ok(:n >= 1 and not exists (select 1 from public.pagos where recibio is null and reserva_id in (select id from public.reservas where pedido_id = :pc)),
                  'al aceptar el comprobante se marca a quién le llegó (todos los pagos del pedido)');
select public.caja_del_mes(:'mes') as c2 \gset
select pg_temp.ok(not exists (select 1 from jsonb_array_elements(:'c2'::jsonb->'sin_asignar') x where x->>'nombre' = 'Caja Prueba'),
                  '…y deja de figurar sin asignar');
select pg_temp.ok(exists (select 1 from jsonb_array_elements(:'c2'::jsonb->'cobros_por_persona') x where x->>'persona' = 'Nico'),
                  'los cobros se suman por persona');
select public.asignar_cobro((select max(id) from public.pagos where reserva_id in (select id from public.reservas where pedido_id = :pc)), 'Silvia');
select pg_temp.ok((select recibio = 'Silvia' from public.pagos where reserva_id in (select id from public.reservas where pedido_id = :pc) order by id desc limit 1),
                  'se puede corregir a quién le pagaron');
select public.anular_gasto(:g2);
select public.caja_del_mes(:'mes') as c3 \gset
select pg_temp.ok((:'c3'::jsonb->>'total_gastos')::int = (:'c2'::jsonb->>'total_gastos')::int - 200000, 'un gasto anulado deja de sumar');
select pg_temp.ok((:'c3'::jsonb->'conceptos') ? 'Edesur', 'los conceptos ya usados quedan para elegir');
reset role;

-- Fijos: cobro del mes en partes, con a quién le pagaron
set role authenticated;
select set_config('request.jwt.claim.sub', :'id_equipo', false);
select public.cargar_fijo('Fija Partes', '1179660002', 6::smallint, extract(isodow from pg_temp.dia_cj(1))::smallint, array[11]::smallint[], pg_temp.dia_cj(1)) as fj \gset
select profesional_id as prof_fj, to_char(desde, 'YYYY-MM') as mes_fj from public.fijos where id = :fj \gset
select (public.panel_cuenta_fijo(:fj, :'mes_fj')->>'debe')::int as debe_fj \gset
select public.registrar_cobro_fijos(:prof_fj, :'mes_fj', 1000, 'transferencia', 'Silvia');
select pg_temp.ok((select recibio = 'Silvia' and monto = 1000 and periodo = :'mes_fj' from public.pagos where fijo_id = :fj order by id desc limit 1),
                  'un fijo puede pagar una parte del mes y queda a quién le pagó');
select public.facturado_del_mes(:'mes_fj') as fm \gset
select pg_temp.ok((:'fm'::jsonb->>'fijos_facturado')::int >= :debe_fj and (:'fm'::jsonb->>'fijos_cobrado')::int >= 1000,
                  'lo facturado del mes y lo cobrado van por separado');
select pg_temp.espera_error(format($$ select public.registrar_cobro_fijos(%s, %L, %s, 'transferencia', 'Nico') $$, :prof_fj, :'mes_fj', :debe_fj), 'PAGO_EXCEDE');
select public.registrar_cobro_fijos(:prof_fj, :'mes_fj', :debe_fj - 1000, 'efectivo', 'Nico');
select pg_temp.ok((select falta = 0 from (select (public.panel_cuenta_fijo(:fj, :'mes_fj')->>'falta')::int as falta) x), '…y con el resto queda pago el mes');
select pg_temp.espera_error(format($$ select public.registrar_cobro_fijos(%s, %L, 100, 'transferencia', 'Nico') $$, :prof_fj, :'mes_fj'), 'YA_PAGO');
reset role;
\o
\echo 'PRUEBAS DE CAJA PASARON'
