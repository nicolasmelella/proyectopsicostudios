-- =====================================================================
-- 26 · Se puede reservar hasta fin del mes que viene
-- Antes: la misma fecha dos meses después (7/12 → 7/2).
-- Ahora: meses calendario completos. Con meses_reserva_maximo = 2 se ve
-- este mes y el que viene enteros (7/12 → 31/1; 1/1 → 28/2).
-- Los fijos ya ocupan 12 semanas para adelante, así que en todo ese
-- período aparecen ocupados.
-- =====================================================================
create or replace function public.fecha_maxima_reserva() returns date
language sql stable set search_path = public as $$
  select (date_trunc('month', public.hoy_ar()) + make_interval(months => public.cfg('meses_reserva_maximo')) - interval '1 day')::date
$$;

update public.config
   set descripcion = 'Meses calendario que se pueden reservar online (2 = este mes y el que viene completos)'
 where clave = 'meses_reserva_maximo';

-- El tope en días que usan algunos controles viejos tiene que cubrir dos meses largos
update public.config set valor = '62' where clave = 'dias_reserva_maximo' and valor::int < 62;
