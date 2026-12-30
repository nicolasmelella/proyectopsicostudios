-- Pruebas de 30_fijo_sin_pagar.sql: fijo reservado sin pagar, con fecha límite, y semanas sacadas.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\ir ../supabase/30_fijo_sin_pagar.sql
\set QUIET 1
\o /dev/null
create or replace function pg_temp.martes_sp(n integer) returns date language sql as $$
  select (date_trunc('week', public.hoy_ar() + 7 * n))::date + 1 $$;
set role authenticated;
select set_config('request.jwt.claim.sub', :'id_equipo', false);
select public.cargar_fijo('Fija Sin Pago', '1179440002', 3::smallint, 2::smallint, array[8]::smallint[], pg_temp.martes_sp(9)) as fj \gset
select pg_temp.martes_sp(9) as desde \gset
select to_char(:'desde'::date, 'YYYY-MM') as mes \gset

-- Guardado sin pagar, con fecha límite
select public.fijo_pagar_hasta(:fj, :'desde');
select pg_temp.ok((select pagar_hasta = :'desde'::date from public.fijos where id = :fj), 'queda anotado hasta qué día tiene que pagar');
select pg_temp.ok((select estado = 'activo' from public.fijos where id = :fj), 'y el horario queda ocupado');

-- Sacar una semana: queda libre y no se cobra
select (public.panel_cuenta_fijo(:fj, :'mes')->>'semanas')::int as sem_antes \gset
select public.liberar_fijo_fecha(:fj, :'desde'::date + 7, 'No reservó esa semana');
select pg_temp.ok((public.panel_cuenta_fijo(:fj, :'mes')->>'semanas')::int = :sem_antes - 1
                  or to_char(:'desde'::date + 7, 'YYYY-MM') <> :'mes', 'la semana sacada no se cobra');

-- Un pago parcial no lo saca de "sin pagar"; completar el mes sí
select (public.panel_cuenta_fijo(:fj, :'mes')->>'debe')::int as debe \gset
select public.registrar_pago(1, 'transferencia', null, :fj, :'mes');
select pg_temp.ok((select pagar_hasta is not null from public.fijos where id = :fj), 'pagó una parte: sigue con fecha límite');
select public.registrar_pago(:debe - 1, 'transferencia', null, :fj, :'mes');
select pg_temp.ok((select pagar_hasta is null from public.fijos where id = :fj), 'pagó el mes: deja de estar sin pagar');

select pg_temp.espera_error('select public.fijo_pagar_hasta(-1, current_date)', 'NO_ENCONTRADO');
reset role;
set role anon;
select pg_temp.espera_error(format($$ select public.fijo_pagar_hasta(%s, current_date) $$, :fj), 'permission denied');
reset role;
