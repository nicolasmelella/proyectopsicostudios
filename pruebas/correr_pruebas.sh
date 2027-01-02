#!/usr/bin/env bash
# Crea una base vacía en un Postgres local y corre 01 + 03 + pruebas.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres ./pruebas/correr_pruebas.sh
set -euo pipefail
cd "$(dirname "$0")/.."
psql -q -c 'drop database if exists psicostudios_prueba' -c 'create database psicostudios_prueba'
psql -q -d psicostudios_prueba -v ON_ERROR_STOP=1 \
  -f pruebas/simular_supabase.sql \
  -f supabase/01_base.sql \
  -f pruebas/probar.sql \
  -f pruebas/probar_mercadopago.sql \
  -f pruebas/probar_calendario.sql \
  -f pruebas/probar_pedidos.sql \
  -f pruebas/probar_comprobantes.sql \
  -f pruebas/probar_avisos.sql \
  -f pruebas/probar_semana.sql \
  -f pruebas/probar_cobros.sql \
  -f pruebas/probar_comentarios.sql \
  -f pruebas/probar_tablero.sql \
  -f pruebas/probar_equipo.sql \
  -f pruebas/probar_permisos.sql \
  -f pruebas/probar_cancelar_pedido.sql \
  -f pruebas/probar_pagos_completos.sql \
  -f pruebas/probar_alertas.sql \
  -f supabase/18_mails.sql \
  -f pruebas/probar_sin_subida.sql \
  -f pruebas/probar_asistente.sql \
  -f pruebas/probar_sin_sena.sql \
  -f pruebas/probar_ya_transferi.sql \
  -f pruebas/probar_vista_ejecutiva.sql \
  -f pruebas/probar_bianki.sql \
  -f pruebas/probar_pago_total.sql \
  -f pruebas/probar_fecha_maxima.sql \
  -f pruebas/probar_caja.sql \
  -f pruebas/probar_modificar_fijo.sql \
  -f pruebas/probar_dias_sin_cobro.sql \
  -f pruebas/probar_fijo_sin_pagar.sql \
  -f pruebas/probar_fijo_nuevo_sin_cobro.sql \
  -f pruebas/probar_mover_horas.sql
./pruebas/probar_a_la_vez.sh
node --experimental-strip-types --no-warnings pruebas/probar_funciones.mjs
node --experimental-strip-types --no-warnings pruebas/probar_envio_avisos.mjs
node --experimental-strip-types --no-warnings pruebas/probar_equipo_admin.mjs
node --experimental-strip-types --no-warnings pruebas/probar_asistente.mjs
node --experimental-strip-types --no-warnings pruebas/probar_bianki.mjs
node --experimental-strip-types --no-warnings pruebas/probar_cargar_ia.mjs
node --experimental-strip-types --no-warnings pruebas/probar_demo_agentes.mjs
node pruebas/probar_tablero.mjs
