// Cuentas del tablero del panel: node pruebas/probar_tablero.mjs
import assert from 'node:assert/strict';
import { acumular, turnosDe, techo } from '../web/js/tablero.js';

const a = acumular([{ fecha: '2027-02-02', horas: 3 }, { fecha: '2027-02-28', horas: 2 }], '2027-02-01', '2027-02-28');
assert.equal(a.length, 28); assert.deepEqual([a[0].total, a[1].total, a[26].total, a[27].total], [0, 3, 3, 5]);

const f = (fecha, hora, x = {}) => ({ fecha, hora, consultorio_id: 1, tipo: 'suelta', reserva_id: 7, ...x });
const t = turnosDe([f('2027-02-02', 11), f('2027-02-02', 10), f('2027-02-02', 8, { reserva_id: 5 }), f('2027-02-03', 9, { tipo: 'fijo', reserva_id: null, fijo_id: 7 }),
  f('2027-02-03', 12, { tipo: 'bloqueo' }), f('2027-02-03', 13, { tipo: 'liberado' }), f('2027-02-03', 14, { tipo: 'solicitud' })], '2027-02-02', 11);
assert.deepEqual(t.map((x) => [x.fecha, x.horas]), [['2027-02-02', [10, 11]], ['2027-02-03', [9]]]);   // el de las 8 ya terminó; bloqueos, liberados y solicitudes no son turnos

for (const [n, e] of [[0, 1], [1, 1], [216, 250], [251, 500], [624, 1000]]) assert.equal(techo(n), e);
console.log('Listo: tablero');
