-- =====================================================================
-- PSICOSTUDIOS · 32_mover_horas.sql
-- Reglas para mover horas (las mismas que "Mi espacio"), para el asistente de WhatsApp:
--   · nunca se devuelve plata ni quedan horas a favor: la hora se reemplaza por otro horario
--   · hasta 48 horas antes, y hasta 2 cambios por mes por persona (cuentan las horas sueltas y las semanas del fijo)
--   · si el horario nuevo cuesta más, la diferencia se paga ANTES: el lugar se guarda 30 minutos y el cambio se hace al
--     recibir la captura (que revisa el equipo). Si no llega, se libera solo y todo queda como estaba
--   · si cuesta menos, no se devuelve
--   · el equipo puede hacer excepciones desde el panel (ahí sí puede quedar sin pagar)
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Requiere 01 a 31. Se puede correr más de una vez. No prende el asistente.
-- Después hay que volver a subir la función asistente-whatsapp.
-- =====================================================================

insert into public.config (clave, valor, descripcion) values
  ('cambios_por_mes', '2', 'Cuántas veces por mes puede mover una hora cada profesional'),
  ('minutos_pagar_diferencia', '30', 'Minutos que se guarda el horario nuevo mientras paga la diferencia')
on conflict (clave) do nothing;
update public.config set valor = '48', descripcion = 'Horas de anticipación mínimas para mover un horario. Con menos no se cambia y la hora se paga igual'
where clave = 'asistente_horas_anticipacion' and valor = '24';

-- Si la hora salió de un fijo con el mes pago: cuánto de su valor ya está incluido en ese mes
alter table public.asistente_cambios add column if not exists incluido integer not null default 0;

-- Cambios que esperan la captura de la diferencia
create table if not exists public.cambios_por_pagar (
  id bigint generated always as identity primary key,
  chat_id bigint not null references public.asistente_chats (id) on delete cascade,
  profesional_id bigint not null references public.profesionales (id),
  tipo text not null check (tipo in ('reserva', 'fijo')),
  referencia bigint not null,          -- la reserva o el fijo
  fecha_original date,                 -- solo fijo: la semana que mueve
  fecha date not null,
  horas smallint[] not null,
  consultorio_id smallint not null references public.consultorios (id),
  diferencia integer not null,
  bloqueo_id bigint references public.bloqueos (id) on delete set null,
  vence timestamptz not null,
  estado text not null default 'esperando' check (estado in ('esperando', 'hecho', 'vencido', 'reemplazado')),
  mensaje_id bigint,                   -- el mensaje con la captura
  creado_en timestamptz not null default now()
);
create index if not exists cambios_por_pagar_prof on public.cambios_por_pagar (profesional_id) where estado = 'esperando';
alter table public.cambios_por_pagar enable row level security;
drop policy if exists "equipo lee cambios por pagar" on public.cambios_por_pagar;
create policy "equipo lee cambios por pagar" on public.cambios_por_pagar for select to authenticated using (public.es_equipo());
revoke all on public.cambios_por_pagar from anon, authenticated;
grant select on public.cambios_por_pagar to authenticated;

-- Cuántos cambios le quedan este mes (el que espera la captura también cuenta)
create or replace function public.cambios_que_quedan(p_prof bigint) returns integer
language sql stable security definer set search_path = public as $$
  select greatest(0, coalesce(public.cfg('cambios_por_mes'), 2)
    - (select count(*) from public.asistente_cambios where profesional_id = p_prof and tipo in ('mover_reserva', 'mover_fijo')
       and date_trunc('month', creado_en at time zone 'America/Argentina/Buenos_Aires') = date_trunc('month', public.ahora_ar()))
    - (select count(*) from public.cambios_por_pagar where profesional_id = p_prof and estado = 'esperando'))::integer
$$;

create or replace function public.asistente_controlar_anticipacion(p_fecha date, p_horas smallint[]) returns void
language plpgsql stable security definer set search_path = public as $$
declare v_h integer := coalesce(public.cfg('asistente_horas_anticipacion'), 48);
begin
  if p_fecha + make_interval(hours => (select min(h) from unnest(p_horas) h)) < public.ahora_ar() + make_interval(hours => v_h) then
    raise exception 'POCA_ANTICIPACION' using hint = format('Faltan menos de %s horas: ya no se puede cambiar y la hora se paga igual.', v_h);
  end if;
end $$;

create or replace function public.asistente_controlar_cambio(p_prof bigint, p_fecha date, p_horas smallint[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.asistente_controlar_anticipacion(p_fecha, p_horas);
  if public.cambios_que_quedan(p_prof) = 0 then
    raise exception 'SIN_CAMBIOS' using hint = format('Ya usó sus %s cambios de este mes. El mes que viene vuelve a tener.', coalesce(public.cfg('cambios_por_mes'), 2));
  end if;
end $$;

-- Suelta el lugar guardado de un cambio que no se pagó
create or replace function public.soltar_cambio_por_pagar(p_id bigint, p_estado text) returns void
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  update public.cambios_por_pagar set estado = p_estado where id = p_id and estado = 'esperando' returning bloqueo_id into v;
  delete from public.ocupaciones where bloqueo_id = v;
  delete from public.bloqueos where id = v;
end $$;

create or replace function public.vencer_cambios_por_pagar() returns integer
language plpgsql security definer set search_path = public as $$
declare k record; n integer := 0;
begin
  for k in select id from public.cambios_por_pagar where estado = 'esperando' and vence < now() for update skip locked loop
    perform public.soltar_cambio_por_pagar(k.id, 'vencido'); n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Mover y liberar, con las reglas nuevas (reemplazan a las de 20_asistente.sql).
-- p_forzar = lo aprueba el equipo: sin límite de anticipación ni de cambios, y la diferencia puede quedar como saldo.
-- ---------------------------------------------------------------------
create or replace function public.asistente_mover_reserva(
  p_chat_id bigint, p_reserva_id bigint, p_fecha date, p_horas smallint[], p_consultorio smallint default null, p_forzar boolean default false
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_prof bigint := public.asistente_quien(p_chat_id);
  r public.reservas;
  v_horas smallint[] := array(select h from unnest(p_horas) h order by 1);
  v_cons smallint;
  v_nuevo integer;
  v_dif integer;
  v_antes text;
  v_modal text := 'suelta';
  v_incluido integer := 0;   -- lo que ya está pago dentro del mes del fijo, si esta hora salió de un fijo
  v_debe boolean;            -- todavía no se pagó nada: cambia lo que debe, no hay diferencia para pagar ahora
begin
  select * into r from public.reservas where id = p_reserva_id and profesional_id = v_prof for update;
  if not found or r.estado not in ('pendiente', 'confirmada') or r.fecha < public.hoy_ar() then
    raise exception 'NO_ENCONTRADO' using hint = 'No hay un turno vigente con ese número a nombre de esta persona';
  end if;
  if not p_forzar then
    if r.estado = 'pendiente' and r.expira_en is not null and public.monto_pagado_reserva(r.id) = 0
       and not exists (select 1 from public.comprobantes k where k.pedido_id = r.pedido_id and k.estado <> 'rechazado') then
      raise exception 'PRIMERO_PAGAR' using hint = 'Ese turno está guardado sin pagar: primero tiene que pagarlo';
    end if;
    perform public.asistente_controlar_cambio(v_prof, r.fecha, r.horas);
  end if;
  if cardinality(v_horas) <> cardinality(r.horas) then
    raise exception 'OTRA_DURACION' using hint = format('El turno es de %s horas: para cambiar la duración hace falta otra reserva o al equipo', cardinality(r.horas));
  end if;
  perform public.validar_horas(p_fecha, v_horas);
  if p_fecha > public.fecha_maxima_reserva() then raise exception 'FECHA_LEJANA'; end if;
  v_antes := format('%s %s-%s hs, %s', to_char(r.fecha, 'DD/MM'), r.horas[1], r.horas[cardinality(r.horas)] + 1,
                    (select nombre from public.consultorios where id = r.consultorio_id));
  delete from public.ocupaciones where reserva_id = r.id;
  v_cons := public.asistente_elegir_consultorio(p_consultorio, r.consultorio_id, p_fecha, v_horas);
  if v_cons is null then
    raise exception 'SIN_LUGAR' using hint = 'Ese horario no está libre: ofrecé otro';
  end if;
  insert into public.ocupaciones (consultorio_id, fecha, hora, reserva_id) select v_cons, p_fecha, h, r.id from unnest(v_horas) h;
  select 'fijo', c.incluido into v_modal, v_incluido from public.asistente_cambios c
  where c.reserva_id = r.id and c.tipo = 'mover_fijo' order by c.id limit 1;
  v_modal := coalesce(v_modal, 'suelta'); v_incluido := coalesce(v_incluido, 0);
  select sum(public.precio_hora(v_modal, h, p_fecha)) into v_nuevo from unnest(v_horas) h;
  v_debe := v_incluido = 0 and public.monto_pagado_reserva(r.id) = 0
            and not exists (select 1 from public.comprobantes k where k.pedido_id = r.pedido_id and k.estado <> 'rechazado');
  v_dif := case when v_debe then 0 else greatest(0, v_nuevo - r.precio_total - v_incluido) end;
  if v_dif > 0 and not p_forzar then
    raise exception 'FALTA_PAGAR' using detail = json_build_object('diferencia', v_dif, 'consultorio', v_cons)::text,
      hint = format('Cuesta %s más: se paga antes de mover', v_dif);
  end if;
  update public.reservas
  set fecha = p_fecha, horas = v_horas, consultorio_id = v_cons, precio_total = case when v_debe then v_nuevo else r.precio_total + v_dif end,
      comentario = concat_ws(' · ', nullif(comentario, ''), 'Movida por el asistente (antes: ' || v_antes || ')')
  where id = r.id returning * into r;
  insert into public.asistente_cambios (chat_id, profesional_id, tipo, detalle, diferencia, reserva_id)
  values (p_chat_id, v_prof, 'mover_reserva', format('De %s a %s %s-%s hs, %s', v_antes, to_char(p_fecha, 'DD/MM'), v_horas[1],
          v_horas[cardinality(v_horas)] + 1, (select nombre from public.consultorios where id = v_cons)),
          v_dif, r.id);
  return json_build_object('movida', true, 'reserva_id', r.id, 'fecha', p_fecha, 'horas', v_horas, 'diferencia', v_dif,
    'consultorio', (select nombre from public.consultorios where id = v_cons),
    'total', r.precio_total, 'pagado', public.monto_pagado_reserva(r.id), 'saldo', r.precio_total - public.monto_pagado_reserva(r.id));
end $$;

create or replace function public.asistente_mover_fijo(
  p_chat_id bigint, p_fijo_id bigint, p_fecha_original date, p_fecha date, p_horas smallint[], p_consultorio smallint default null,
  p_forzar boolean default false
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_prof bigint := public.asistente_quien(p_chat_id);
  f public.fijos := public.asistente_fijo_de(v_prof, p_fijo_id, p_fecha_original);
  v_horas smallint[] := array(select h from unnest(p_horas) h order by 1);
  v_cons smallint;
  v_viejo integer;
  v_nuevo integer;
  v_pago boolean;
  v_precio integer;
  v_id bigint;
begin
  if not p_forzar then perform public.asistente_controlar_cambio(v_prof, p_fecha_original, f.horas); end if;
  if cardinality(v_horas) <> cardinality(f.horas) then
    raise exception 'OTRA_DURACION' using hint = format('Su fijo es de %s horas: para cambiar la duración, al equipo', cardinality(f.horas));
  end if;
  perform public.validar_horas(p_fecha, v_horas);
  if p_fecha > public.fecha_maxima_reserva() then raise exception 'FECHA_LEJANA'; end if;
  insert into public.fijo_excepciones (fijo_id, fecha, motivo)
  values (f.id, p_fecha_original, 'Movido por el asistente al ' || to_char(p_fecha, 'DD/MM')) on conflict do nothing;
  delete from public.ocupaciones where fijo_id = f.id and fecha = p_fecha_original;
  v_cons := public.asistente_elegir_consultorio(p_consultorio, f.consultorio_id, p_fecha, v_horas);
  if v_cons is null then raise exception 'SIN_LUGAR' using hint = 'Ese horario no está libre: ofrecé otro'; end if;
  select sum(public.precio_hora('fijo', h, p_fecha_original)) into v_viejo from unnest(f.horas) h;
  select sum(public.precio_hora('fijo', h, p_fecha)) into v_nuevo from unnest(v_horas) h;
  -- mes pago: solo la diferencia; mes sin pagar: esa semana sale del fijo y se cobra el horario nuevo
  v_pago := public.asistente_mes_fijo_pago(f.id, p_fecha_original);
  if v_pago and v_nuevo > v_viejo and not p_forzar then
    raise exception 'FALTA_PAGAR' using detail = json_build_object('diferencia', v_nuevo - v_viejo, 'consultorio', v_cons)::text,
      hint = format('Cuesta %s más: se paga antes de mover', v_nuevo - v_viejo);
  end if;
  v_precio := case when v_pago then greatest(0, v_nuevo - v_viejo) else v_nuevo end;
  insert into public.reservas (profesional_id, consultorio_id, fecha, horas, precio_total, estado, origen, comentario)
  values (v_prof, v_cons, p_fecha, v_horas, v_precio, 'confirmada', 'panel',
          'Semana de su fijo del ' || to_char(p_fecha_original, 'DD/MM') || ', movida por el asistente')
  returning id into v_id;
  insert into public.ocupaciones (consultorio_id, fecha, hora, reserva_id) select v_cons, p_fecha, h, v_id from unnest(v_horas) h;
  insert into public.asistente_cambios (chat_id, profesional_id, tipo, detalle, diferencia, reserva_id, fijo_id, incluido)
  values (p_chat_id, v_prof, 'mover_fijo', format('Fijo del %s pasa al %s %s-%s hs, %s', to_char(p_fecha_original, 'DD/MM'), to_char(p_fecha, 'DD/MM'),
          v_horas[1], v_horas[cardinality(v_horas)] + 1, (select nombre from public.consultorios where id = v_cons)), greatest(0, v_nuevo - v_viejo), v_id, f.id,
          case when v_pago then v_viejo else 0 end);
  return json_build_object('movido', true, 'fecha', p_fecha, 'horas', v_horas, 'consultorio', (select nombre from public.consultorios where id = v_cons),
    'mes_pago', v_pago, 'a_pagar', v_precio,
    'explicacion', case when v_pago and v_precio = 0 then 'Sin costo extra'
                        when v_pago then 'Diferencia de precio a pagar'
                        else 'Esa semana no se cobra en el fijo; este horario se paga junto con el mes' end);
end $$;

create or replace function public.asistente_liberar_fijo(p_chat_id bigint, p_fijo_id bigint, p_fecha date, p_forzar boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_prof bigint := public.asistente_quien(p_chat_id);
  f public.fijos := public.asistente_fijo_de(v_prof, p_fijo_id, p_fecha);
  v_pago boolean := public.asistente_mes_fijo_pago(f.id, p_fecha);
begin
  -- con el mes pago se puede liberar siempre (no se devuelve nada). Sin pagar, fuera de término la semana se cobra igual: lo ve el equipo
  if not p_forzar and not v_pago then perform public.asistente_controlar_anticipacion(p_fecha, f.horas); end if;
  insert into public.fijo_excepciones (fijo_id, fecha, motivo) values (f.id, p_fecha, 'Avisó por WhatsApp que no viene (asistente)') on conflict do nothing;
  delete from public.ocupaciones where fijo_id = f.id and fecha = p_fecha;
  insert into public.asistente_cambios (chat_id, profesional_id, tipo, detalle, fijo_id)
  values (p_chat_id, v_prof, 'liberar_fijo', format('Liberó su fijo del %s%s', to_char(p_fecha, 'DD/MM'),
          case when v_pago then ' (mes pago: no se devuelve)' else ' (esa semana no se cobra)' end), f.id);
  return json_build_object('liberado', true, 'fecha', p_fecha,
    'mes_pago', v_pago,
    'explicacion', case when v_pago then 'Ese mes ya está pago: no se devuelve. Si quería usar esas horas otro día, convenía moverlas'
                        else 'Ese mes todavía no está pago: esa semana no se le cobra' end);
end $$;

create or replace function public.asistente_liberar_reserva(p_chat_id bigint, p_reserva_id bigint, p_forzar boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_prof bigint := public.asistente_quien(p_chat_id);
  r public.reservas;
  v_pagado integer;
begin
  select * into r from public.reservas where id = p_reserva_id and profesional_id = v_prof for update;
  if not found or r.estado not in ('pendiente', 'confirmada') or r.fecha < public.hoy_ar() then
    raise exception 'NO_ENCONTRADO' using hint = 'No hay un turno vigente con ese número a nombre de esta persona';
  end if;
  v_pagado := public.monto_pagado_reserva(r.id);
  if not p_forzar and v_pagado = 0 then
    raise exception 'LO_VE_EL_EQUIPO' using hint = 'Ese turno no figura pago: la cancelación la ve el equipo';
  end if;
  update public.reservas set estado = 'cancelada', cancelada_en = now(),
         motivo_cancelacion = 'Canceló por WhatsApp (asistente)' || case when v_pagado > 0 then ': lo pagado no se devuelve' else '' end
  where id = r.id;
  delete from public.ocupaciones where reserva_id = r.id;
  insert into public.asistente_cambios (chat_id, profesional_id, tipo, detalle, reserva_id)
  values (p_chat_id, v_prof, 'liberar_turno', format('Canceló su turno del %s%s', to_char(r.fecha, 'DD/MM'),
          case when v_pagado > 0 then ' (pagado: no se devuelve)' else ' (no había pagado)' end), r.id);
  return json_build_object('cancelado', true, 'fecha', r.fecha, 'pagado', v_pagado,
    'explicacion', case when v_pagado > 0 then 'Lo que pagó no se devuelve ni queda a favor'
                        else 'No había pagado: se canceló y el horario quedó libre' end);
end $$;

-- ---------------------------------------------------------------------
-- Lo que usa el asistente para mover: lo hace en el momento o, si hay diferencia, guarda el lugar y espera la captura
-- ---------------------------------------------------------------------
create or replace function public.asistente_pedir_cambio(
  p_chat_id bigint, p_tipo text, p_referencia bigint, p_fecha date, p_horas smallint[], p_fecha_original date default null, p_consultorio smallint default null
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_prof bigint := public.asistente_quien(p_chat_id);
  v_horas smallint[] := array(select h from unnest(p_horas) h order by 1);
  v_res json;
  v_error text;
  v_detalle text;
  v_dif integer;
  v_cons smallint;
  v_bloqueo bigint;
  v_vence timestamptz := now() + make_interval(mins => coalesce(public.cfg('minutos_pagar_diferencia'), 30));
  k record;
begin
  perform pg_advisory_xact_lock(hashtext('cambio'), v_prof::integer);   -- dos pedidos juntos de la misma persona: de a uno
  for k in select id from public.cambios_por_pagar where profesional_id = v_prof and estado = 'esperando' loop
    perform public.soltar_cambio_por_pagar(k.id, 'reemplazado');
  end loop;
  begin
    if p_tipo = 'fijo' then v_res := public.asistente_mover_fijo(p_chat_id, p_referencia, p_fecha_original, p_fecha, v_horas, p_consultorio);
    else v_res := public.asistente_mover_reserva(p_chat_id, p_referencia, p_fecha, v_horas, p_consultorio); end if;
  exception when raise_exception then
    get stacked diagnostics v_error = message_text, v_detalle = pg_exception_detail;
    if v_error <> 'FALTA_PAGAR' then raise; end if;
  when unique_violation then   -- otra persona lo tomó en el mismo instante
    raise exception 'SIN_LUGAR' using hint = 'Ese horario se acaba de ocupar: ofrecé otro';
  end;
  if v_res is not null then
    return (v_res::jsonb || jsonb_build_object('hecho', true, 'cambios_que_quedan', public.cambios_que_quedan(v_prof)))::json;
  end if;
  v_dif := (v_detalle::json->>'diferencia')::integer; v_cons := (v_detalle::json->>'consultorio')::smallint;
  if v_horas[cardinality(v_horas)] - v_horas[1] + 1 <> cardinality(v_horas) then
    raise exception 'HORAS_SEPARADAS' using hint = 'Las horas tienen que ser seguidas';
  end if;
  begin
  insert into public.bloqueos (consultorio_id, fecha, hora_desde, hora_hasta, motivo)
  values (v_cons, p_fecha, v_horas[1], v_horas[cardinality(v_horas)] + 1, 'Guardado mientras paga la diferencia de un cambio') returning id into v_bloqueo;
  -- las horas que ya son de este mismo turno no hace falta guardarlas
  insert into public.ocupaciones (consultorio_id, fecha, hora, bloqueo_id)
  select v_cons, p_fecha, h, v_bloqueo from unnest(v_horas) h
  where not exists (select 1 from public.ocupaciones o where o.consultorio_id = v_cons and o.fecha = p_fecha and o.hora = h
                    and (case when p_tipo = 'fijo' then o.fijo_id else o.reserva_id end) = p_referencia);
  exception when unique_violation then
    raise exception 'SIN_LUGAR' using hint = 'Ese horario se acaba de ocupar: ofrecé otro';
  end;
  insert into public.cambios_por_pagar (chat_id, profesional_id, tipo, referencia, fecha_original, fecha, horas, consultorio_id, diferencia, bloqueo_id, vence)
  values (p_chat_id, v_prof, case when p_tipo = 'fijo' then 'fijo' else 'reserva' end, p_referencia, p_fecha_original, p_fecha, v_horas, v_cons, v_dif, v_bloqueo, v_vence);
  return json_build_object('hecho', false, 'diferencia', v_dif, 'guardado_hasta', v_vence, 'fecha', p_fecha, 'horas', v_horas,
    'consultorio', (select nombre from public.consultorios where id = v_cons),
    'explicacion', 'El cambio todavía NO está hecho: se hace al recibir la captura de la diferencia. Mientras tanto su turno queda como estaba');
end $$;

-- Llegó la captura de la diferencia: se hace el cambio y el equipo revisa el comprobante
create or replace function public.asistente_confirmar_cambio(p_chat_id bigint, p_mensaje_id bigint) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_prof bigint := public.asistente_quien(p_chat_id);
  k public.cambios_por_pagar;
  v_res json;
begin
  perform pg_advisory_xact_lock(hashtext('cambio'), v_prof::integer);
  select * into k from public.cambios_por_pagar where chat_id = p_chat_id and profesional_id = v_prof and estado = 'esperando' for update;
  if not found then
    raise exception 'SIN_CAMBIO_ESPERANDO' using hint = 'No hay un cambio esperando pago (o se venció). Si ya transfirió, pasalo al equipo';
  end if;
  if not exists (select 1 from public.asistente_mensajes where id = p_mensaje_id and chat_id = p_chat_id and rol = 'cliente'
                 and media is not null and tipo in ('imagen', 'documento') and creado_en >= k.creado_en) then
    raise exception 'SIN_CAPTURA' using hint = 'Hace falta la captura o el PDF de esta transferencia';
  end if;
  perform public.soltar_cambio_por_pagar(k.id, 'hecho');
  update public.cambios_por_pagar set mensaje_id = p_mensaje_id where id = k.id;
  if k.tipo = 'fijo' then v_res := public.asistente_mover_fijo(p_chat_id, k.referencia, k.fecha_original, k.fecha, k.horas, k.consultorio_id, true);
  else v_res := public.asistente_mover_reserva(p_chat_id, k.referencia, k.fecha, k.horas, k.consultorio_id, true); end if;
  perform public.asistente_derivar(p_chat_id, format('Revisar el comprobante de $%s (diferencia por mover una hora) y cargar el pago', k.diferencia));
  return (v_res::jsonb || jsonb_build_object('hecho', true, 'diferencia', k.diferencia, 'cambios_que_quedan', public.cambios_que_quedan(v_prof)))::json;
end $$;

-- Permisos: solo el servidor
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('cambios_que_quedan', 'asistente_controlar_anticipacion', 'asistente_controlar_cambio',
             'soltar_cambio_por_pagar', 'vencer_cambios_por_pagar', 'asistente_mover_reserva', 'asistente_mover_fijo', 'asistente_liberar_fijo',
             'asistente_liberar_reserva', 'asistente_pedir_cambio', 'asistente_confirmar_cambio') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    execute format('grant execute on function %s to service_role', f.firma);
  end loop;
end $$;

-- Cada minuto: liberar los lugares que no se pagaron
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'psicostudios-cambios-por-pagar';
    perform cron.schedule('psicostudios-cambios-por-pagar', '* * * * *', $c$ select public.vencer_cambios_por_pagar() $c$);
  end if;
end $$;

-- Lo que el asistente sabe: solo se cambia si sigue con el texto inicial (no pisa lo que haya corregido el equipo)
update public.asistente_conocimiento set respuesta =
  'No se devuelve el dinero. Si no podés venir, reemplazás la hora por otro horario libre: hasta 48 horas antes y hasta dos veces por mes. Si el horario nuevo cuesta más, pagás la diferencia en el momento. Con menos de 48 horas ya no se puede cambiar y la hora se paga igual.'
where pregunta = '¿Puedo cancelar o cambiar una reserva?' and respuesta like 'Sí, avisando con 24 hs%';
update public.asistente_conocimiento set respuesta =
  'Se paga el total en el momento, por transferencia. El horario queda guardado unos minutos mientras pagás y la reserva se confirma al recibir el pago.'
where pregunta = '¿Cómo se paga una reserva por horas?' and respuesta like 'Podés pagar el total o una seña%';
update public.asistente_ejemplos set respuesta = replace(respuesta, 'Podés cancelar o reprogramar hasta 24 hs antes, sin cargo.', 'Si no podés venir, la cambiás por otro horario hasta 48 hs antes.')
where respuesta like '%hasta 24 hs antes, sin cargo.%';

select 'Listo: reglas nuevas para mover horas (48 horas, 2 cambios por mes, sin horas a favor)' as resultado;
