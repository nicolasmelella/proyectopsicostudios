-- Pruebas de 32_mover_horas.sql: 48 horas, 2 cambios por mes, diferencia pagada antes, sin plata ni horas a favor.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\ir ../supabase/32_mover_horas.sql
\ir ../supabase/32_mover_horas.sql
\set QUIET 1
\o /dev/null
select pg_temp.ok((select valor = '48' from public.config where clave = 'asistente_horas_anticipacion'), 'mover: hasta 48 horas antes');
select pg_temp.ok((select respuesta like 'No se devuelve el dinero%' from public.asistente_conocimiento where pregunta = '¿Puedo cancelar o cambiar una reserva?'), 'el asistente sabe la regla nueva');

-- Una semana lejana (lunes) y dos personas con su chat
create temp table mh as select ((date_trunc('week', public.hoy_ar() + 21))::date) as l;
select l, l + 1 as ma, l + 2 as mi, l + 3 as ju, l + 4 as vi from mh \gset
insert into public.profesionales (nombre, whatsapp, profesion) values ('Mora Mueve', '1166660001', 'Psicóloga') returning id as mora \gset
insert into public.profesionales (nombre, whatsapp, profesion) values ('Otto Otro', '1166660002', 'Psicólogo') returning id as otto \gset
select (public.asistente_entrada('5491166660001', 'Mora', 'hola', 'texto', null, 'wamid.mh1')::jsonb->>'chat_id')::bigint as chm \gset
select (public.asistente_entrada('5491166660002', 'Otto', 'hola', 'texto', null, 'wamid.mh2')::jsonb->>'chat_id')::bigint as cho \gset
delete from public.ocupaciones where fecha between :'l' and :'vi';
create or replace function pg_temp.turno(p_prof bigint, p_cons int, p_fecha date, p_horas smallint[], p_total int, p_pagado int) returns bigint language plpgsql as $$
declare v bigint;
begin
  insert into public.reservas (profesional_id, consultorio_id, fecha, horas, precio_total, estado, origen)
  values (p_prof, p_cons, p_fecha, p_horas, p_total, case when p_pagado > 0 then 'confirmada' else 'pendiente' end, 'panel') returning id into v;
  insert into public.ocupaciones (consultorio_id, fecha, hora, reserva_id) select p_cons, p_fecha, h, v from unnest(p_horas) h;
  if p_pagado > 0 then insert into public.pagos (reserva_id, monto, medio) values (v, p_pagado, 'transferencia'); end if;
  return v;
end $$;
select pg_temp.turno(:mora, 1, :'ma', array[10]::smallint[], 8500, 8500) as r1 \gset

-- Cuesta más: guarda el lugar, no mueve, y nadie más lo puede tomar
create temp table mh1 as select public.asistente_pedir_cambio(:chm, 'reserva', :r1, :'mi', array[18]::smallint[])::jsonb as r;
select pg_temp.ok((select r->>'hecho' = 'false' and (r->>'diferencia')::int = 500 and (r->>'guardado_hasta')::timestamptz between now() + interval '29 minutes' and now() + interval '31 minutes' from mh1), 'más caro: pide la diferencia y guarda el lugar 30 minutos');
select pg_temp.ok((select fecha = :'ma' and precio_total = 8500 from public.reservas where id = :r1), 'mientras no paga, el turno queda como estaba');
select pg_temp.turno(:otto, 2, :'ma', array[14]::smallint[], 9000, 9000) as o1 \gset
select pg_temp.espera_error(format($$select public.asistente_pedir_cambio(%s, 'reserva', %s, %L, array[18]::smallint[], null, 1::smallint)$$, :cho, :o1, :'mi'), 'SIN_LUGAR');
select pg_temp.ok(public.cambios_que_quedan(:mora) = 1, 'el cambio que espera pago ya cuenta');
-- sin captura no se hace; la captura de otra persona no sirve; una captura vieja tampoco
select pg_temp.espera_error(format($$select public.asistente_confirmar_cambio(%s, (select max(id) from public.asistente_mensajes where chat_id = %s))$$, :chm, :chm), 'SIN_CAPTURA');
select public.asistente_entrada('5491166660002', 'Otto', '', 'imagen', '{"id":"f-otto"}', 'wamid.mh3');
select max(id) as foto_otto from public.asistente_mensajes where chat_id = :cho \gset
select pg_temp.espera_error(format($$select public.asistente_confirmar_cambio(%s, %s)$$, :chm, :foto_otto), 'SIN_CAPTURA');
select pg_temp.espera_error(format($$select public.asistente_confirmar_cambio(%s, %s)$$, :cho, :foto_otto), 'SIN_CAMBIO_ESPERANDO');
select public.asistente_entrada('5491166660001', 'Mora', '', 'imagen', '{"id":"f-mora"}', 'wamid.mh4');
select max(id) as foto from public.asistente_mensajes where chat_id = :chm \gset
update public.asistente_mensajes set creado_en = now() - interval '1 day' where id = :foto;
select pg_temp.espera_error(format($$select public.asistente_confirmar_cambio(%s, %s)$$, :chm, :foto), 'SIN_CAPTURA');
update public.asistente_mensajes set creado_en = now() where id = :foto;

-- Pasó la media hora: se libera solo y no usó el cambio
update public.cambios_por_pagar set vence = now() - interval '1 second' where profesional_id = :mora;
select pg_temp.ok(public.vencer_cambios_por_pagar() = 1, 'a los 30 minutos sin captura se vence');
select pg_temp.ok(public.libre(1::smallint, :'mi', array[18]::smallint[]) and public.cambios_que_quedan(:mora) = 2, 'el lugar queda libre y no gastó un cambio');
select pg_temp.espera_error(format($$select public.asistente_confirmar_cambio(%s, %s)$$, :chm, :foto), 'SIN_CAMBIO_ESPERANDO');

-- Lo pide de nuevo y paga: recién ahí se mueve
select public.asistente_pedir_cambio(:chm, 'reserva', :r1, :'ju', array[15]::smallint[]);
select public.asistente_pedir_cambio(:chm, 'reserva', :r1, :'mi', array[18]::smallint[]);
select pg_temp.ok((select count(*) = 1 from public.cambios_por_pagar where profesional_id = :mora and estado = 'esperando') and public.libre(1::smallint, :'ju', array[15]::smallint[]), 'un solo lugar guardado por persona: el anterior se suelta');
update public.asistente_mensajes set creado_en = clock_timestamp() where id = :foto;
create temp table mh2 as select public.asistente_confirmar_cambio(:chm, :foto)::jsonb as r;
select pg_temp.ok((select r->>'hecho' = 'true' and (r->>'cambios_que_quedan')::int = 1 from mh2), 'con la captura se hace el cambio y le queda uno');
select pg_temp.ok((select fecha = :'mi' and horas = array[18]::smallint[] and precio_total = 9000 from public.reservas where id = :r1) and public.libre(1::smallint, :'ma', array[10]::smallint[]), 'queda en el horario nuevo y el viejo libre');
select pg_temp.ok((select atender and motivo_atender like '%comprobante de $500%' from public.asistente_chats where id = :chm), 'el equipo lo ve para revisar el comprobante');
select pg_temp.ok((select count(*) = 1 from public.ocupaciones where reserva_id = :r1) and not exists (select 1 from public.bloqueos where motivo like 'Guardado mientras paga%'), 'no queda nada guardado de más');

-- Más barato: se mueve en el momento, no se devuelve nada. Y el tercero del mes no va
create temp table mh3 as select public.asistente_pedir_cambio(:chm, 'reserva', :r1, :'vi', array[9]::smallint[])::jsonb as r;
select pg_temp.ok((select r->>'hecho' = 'true' and (r->>'cambios_que_quedan')::int = 0 from mh3) and (select precio_total = 9000 from public.reservas where id = :r1), 'más barato: se mueve y no se devuelve la diferencia');
select pg_temp.espera_error(format($$select public.asistente_pedir_cambio(%s, 'reserva', %s, %L, array[10]::smallint[])$$, :chm, :r1, :'vi'), 'SIN_CAMBIOS');
update public.asistente_cambios set creado_en = creado_en - interval '1 month' where profesional_id = :mora;
select pg_temp.ok(public.cambios_que_quedan(:mora) = 2, 'el mes siguiente vuelve a tener dos');

-- Correr una hora en el mismo consultorio (se pisa con su propio turno)
select pg_temp.turno(:mora, 3, :'ju', array[11, 12]::smallint[], 17000, 17000) as r2 \gset
create temp table mh4 as select public.asistente_pedir_cambio(:chm, 'reserva', :r2, :'ju', array[12, 13]::smallint[])::jsonb as r;
select pg_temp.ok((select r->>'hecho' = 'false' and (r->>'diferencia')::int = 500 from mh4), 'correr una hora sobre su propio turno también guarda el lugar');
update public.asistente_mensajes set creado_en = clock_timestamp() where id = :foto;
select public.asistente_confirmar_cambio(:chm, :foto);
select pg_temp.ok((select array_agg(hora order by hora) = array[12, 13]::smallint[] from public.ocupaciones where reserva_id = :r2), 'y al pagar queda de 12 a 14');

-- Menos de 48 horas: no se cambia
select pg_temp.turno(:otto, 4, (public.ahora_ar() + interval '47 hours')::date, array[extract(hour from public.ahora_ar() + interval '47 hours')]::smallint[], 9000, 9000) as o2 \gset
select pg_temp.espera_error(format($$select public.asistente_pedir_cambio(%s, 'reserva', %s, %L, array[9]::smallint[])$$, :cho, :o2, :'vi'), 'POCA_ANTICIPACION');
-- Lo que cargó el equipo sin pagar: cambia lo que debe, sin pagar antes
select pg_temp.turno(:otto, 4, :'ma', array[9]::smallint[], 8500, 0) as o3 \gset
create temp table mh5 as select public.asistente_pedir_cambio(:cho, 'reserva', :o3, :'ma', array[19]::smallint[])::jsonb as r;
select pg_temp.ok((select r->>'hecho' = 'true' from mh5) and (select precio_total = 9000 from public.reservas where id = :o3), 'sin pagar (lo cargó el equipo): se mueve y cambia lo que debe');
-- Guardado por la web sin pagar: primero se paga
update public.reservas set expira_en = now() + interval '20 minutes' where id = :o3;
select pg_temp.espera_error(format($$select public.asistente_pedir_cambio(%s, 'reserva', %s, %L, array[9]::smallint[])$$, :cho, :o3, :'vi'), 'PRIMERO_PAGAR');
-- ...salvo que ya haya mandado el comprobante y falte revisarlo: se puede mover y, si cuesta más, paga la diferencia
insert into public.pedidos (profesional_id) values (:otto) returning id as pe \gset
update public.reservas set pedido_id = :pe, horas = array[19]::smallint[], precio_total = 8500 where id = :o3;
insert into public.comprobantes (pedido_id, ruta) values (:pe, 'prueba-mover/1.jpg');
create temp table mh10 as select public.asistente_pedir_cambio(:cho, 'reserva', :o3, :'vi', array[17]::smallint[])::jsonb as r;
select pg_temp.ok((select r->>'hecho' = 'false' and (r->>'diferencia')::int = 500 from mh10), 'con el comprobante en revisión no le pide pagar de nuevo: solo la diferencia');
-- Nadie mueve lo de otra persona
select pg_temp.espera_error(format($$select public.asistente_pedir_cambio(%s, 'reserva', %s, %L, array[9]::smallint[])$$, :cho, :r2, :'vi'), 'NO_ENCONTRADO');

-- Fijo con el mes pago
update public.asistente_cambios set creado_en = creado_en - interval '1 month' where profesional_id = :mora;
insert into public.fijos (profesional_id, consultorio_id, dia_semana, horas, precio_semanal, estado, desde) values (:mora, 5, 1, array[9]::smallint[], 8200, 'activo', :'l') returning id as fj \gset
select public.ocupar_fijo(:fj, false);
insert into public.pagos (fijo_id, periodo, monto, medio) values (:fj, to_char(:'l'::date, 'YYYY-MM'), 32800, 'transferencia');
create temp table mh6 as select public.asistente_pedir_cambio(:chm, 'fijo', :fj, :'ma', array[11]::smallint[], :'l')::jsonb as r;
select pg_temp.ok((select r->>'hecho' = 'true' and (r->>'a_pagar')::int = 0 from mh6), 'una semana del fijo, mismo precio: se mueve sin pagar nada');
select reserva_id as rf from public.asistente_cambios where fijo_id = :fj and tipo = 'mover_fijo' \gset
create temp table mh7 as select public.asistente_pedir_cambio(:chm, 'reserva', :rf, :'mi', array[16]::smallint[])::jsonb as r;
select pg_temp.ok((select (r->>'diferencia')::int = 300 from mh7), 'moverla otra vez: paga solo la diferencia del fijo, no la hora entera');
update public.cambios_por_pagar set vence = now() - interval '1 second' where estado = 'esperando'; select public.vencer_cambios_por_pagar();

-- Liberar y cancelar: nunca quedan horas a favor
select count(*) as antes from public.horas_a_favor \gset
select public.extender_fijos();
select min(fecha) as lib from public.ocupaciones where fijo_id = :fj and to_char(fecha, 'YYYY-MM') = to_char(:'l'::date, 'YYYY-MM') \gset
insert into public.pagos (fijo_id, periodo, monto, medio) select :fj, to_char(:'l'::date + 28, 'YYYY-MM'), 32800, 'transferencia' where to_char(:'l'::date + 28, 'YYYY-MM') <> to_char(:'l'::date, 'YYYY-MM');
select min(fecha) as lib from public.ocupaciones where fijo_id = :fj \gset
create temp table mh8 as select public.asistente_liberar_fijo(:chm, :fj, :'lib')::jsonb as r;
select pg_temp.ok((select (r->>'mes_pago')::boolean and r->'horas_a_favor' is null from mh8), 'libera una semana con el mes pago: no se devuelve');
select public.asistente_liberar_reserva(:chm, :r2);
select pg_temp.ok((select estado = 'cancelada' from public.reservas where id = :r2) and (select count(*) = :antes from public.horas_a_favor), 'cancela un turno pago: se libera y no queda nada a favor');
select pg_temp.espera_error(format($$select public.asistente_liberar_reserva(%s, %s)$$, :cho, :o3), 'LO_VE_EL_EQUIPO');

-- El equipo sí puede hacer la excepción, y ahí la diferencia puede quedar sin pagar
create temp table mh9 as select public.asistente_mover_reserva(:chm, :r1, :'vi', array[20]::smallint[], null, true)::jsonb as r;
select pg_temp.ok((select r->>'movida' = 'true' from mh9), 'el equipo puede aprobar una excepción');

-- Nada de esto se puede llamar desde la web ni desde una cuenta
select pg_temp.ok(not has_function_privilege('anon', 'public.asistente_pedir_cambio(bigint,text,bigint,date,smallint[],date,smallint)', 'execute')
  and not has_function_privilege('authenticated', 'public.asistente_confirmar_cambio(bigint,bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.asistente_mover_reserva(bigint,bigint,date,smallint[],smallint,boolean)', 'execute')
  and not has_table_privilege('anon', 'public.cambios_por_pagar', 'select'), 'solo lo puede usar el servidor');
