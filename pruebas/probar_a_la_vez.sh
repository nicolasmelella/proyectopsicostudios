#!/usr/bin/env bash
# 20 personas piden a la vez horas que se pisan (reservas por horas y fijos, mismo consultorio): tiene que entrar una sola.
# Usa la base que deja armada correr_pruebas.sh.
set -euo pipefail
Q=(psql -q -At -d psicostudios_prueba -v ON_ERROR_STOP=1)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
IFS='|' read -r dia cons < <("${Q[@]}" -c "select d::date, c from generate_series(public.hoy_ar() + 7, public.fecha_maxima_reserva() - 7, '1 day') d, generate_series(1, 5) c
  where extract(isodow from d) <= 5 and not exists (select 1 from public.ocupaciones o where o.consultorio_id = c and o.fecha >= d::date
    and extract(isodow from o.fecha) = extract(isodow from d) and o.hora between 9 and 13) order by 1, 2 limit 1")
[ -n "$cons" ] || { echo "ERROR: no hay un horario libre para probar"; exit 1; }
inicio=$("${Q[@]}" -c "select clock_timestamp() + interval '4 seconds'")
for i in $(seq 1 20); do
  # todos incluyen las 11: unos piden 10 y 11, otros 11 y 12; uno de cada cuatro lo pide como fijo
  h=$([ $((i % 2)) = 0 ] && echo "10,11" || echo "11,12"); tel="11900000$(printf %02d "$i")"
  if [ $((i % 4)) = 0 ]; then
    sql="select public.crear_fijo_web('Persona $i', '$tel', 'Psi', 'p$i@prueba.com', extract(isodow from date '$dia')::smallint, array[$h]::smallint[], '$dia', $cons::smallint)"
  else
    sql="select public.crear_pedido('Persona $i', '$tel', 'Psi', 'p$i@prueba.com', '[{\"fecha\":\"$dia\",\"horas\":[$h],\"consultorio\":$cons}]')"
  fi
  "${Q[@]}" -c "set role anon" -c "select pg_sleep_until('$inicio')" -c "$sql" > "$tmp/$i.ok" 2> "$tmp/$i.err" &
done
wait || true
entraron=0; rechazados=0
for i in $(seq 1 20); do
  if [ ! -s "$tmp/$i.err" ]; then entraron=$((entraron + 1)); elif grep -qE "OCUPADO|SIN_LUGAR" "$tmp/$i.err"; then rechazados=$((rechazados + 1)); else cat "$tmp/$i.err"; fi
done
duenos=$("${Q[@]}" -c "select count(distinct coalesce('r' || reserva_id, 'f' || fijo_id)) from public.ocupaciones where consultorio_id = $cons and fecha = '$dia' and hora between 10 and 12")
sobras=$("${Q[@]}" -c "select (select count(*) from public.reservas r join public.profesionales p on p.id = r.profesional_id where p.nombre like 'Persona %') + (select count(*) from public.fijos f join public.profesionales p on p.id = f.profesional_id where p.nombre like 'Persona %')")
echo "20 a la vez: entró $entraron, ocupado para $rechazados, dueños del horario $duenos, reservas creadas $sobras"
[ "$entraron $rechazados $duenos $sobras" = "1 19 1 1" ] || { echo "ERROR: se pisaron"; exit 1; }
