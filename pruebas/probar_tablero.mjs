// Cuentas del tablero del panel: node pruebas/probar_tablero.mjs
import assert from 'node:assert/strict';
import { acumular, paraLaMeta, turnosDe, techo } from '../web/js/tablero.js';
import { columnas, diaVacio, horasPorPunto } from '../web/js/tablero-horas.js';
import { momentoDe, monedasDe, saludoDe } from '../web/js/tablero-dibujos.js';

const a = acumular([{ fecha: '2027-02-02', horas: 3 }, { fecha: '2027-02-28', horas: 2 }], '2027-02-01', '2027-02-28');
assert.equal(a.length, 28); assert.deepEqual([a[0].total, a[1].total, a[26].total, a[27].total], [0, 3, 3, 5]);

const f = (fecha, hora, x = {}) => ({ fecha, hora, consultorio_id: 1, tipo: 'suelta', reserva_id: 7, ...x });
const t = turnosDe([f('2027-02-02', 11), f('2027-02-02', 10), f('2027-02-02', 8, { reserva_id: 5 }), f('2027-02-03', 9, { tipo: 'fijo', reserva_id: null, fijo_id: 7 }),
  f('2027-02-03', 12, { tipo: 'bloqueo' }), f('2027-02-03', 13, { tipo: 'liberado' }), f('2027-02-03', 14, { tipo: 'solicitud' })], '2027-02-02', 11);
assert.deepEqual(t.map((x) => [x.fecha, x.horas]), [['2027-02-02', [10, 11]], ['2027-02-03', [9]]]);   // el de las 8 ya terminó; bloqueos, liberados y solicitudes no son turnos

for (const [n, e] of [[0, 1], [1, 1], [216, 250], [251, 500], [624, 1000]]) assert.equal(techo(n), e);
assert.deepEqual(paraLaMeta({ meta: 1000, valor: 400, horas: 4, diasQuedan: 3 }), { falta: 600, horas: 6, porDia: 2 });
assert.deepEqual(paraLaMeta({ meta: 1000, valor: 1200, horas: 4, diasQuedan: 3 }), { falta: 0, horas: 0, porDia: 0 });
assert.deepEqual(paraLaMeta({ meta: 1000, valor: 0, horas: 0, diasQuedan: 3 }), { falta: 1000, horas: 0, porDia: 0 });

assert.deepEqual(monedasDe(500, 250, 1000), { llenas: 15, vacias: 15 });
assert.deepEqual(monedasDe(2000, 2500, 1000), { llenas: 60, vacias: 0 });   // pasada la meta no rebalsa
assert.deepEqual(monedasDe(0, 500, 1000), { llenas: 30, vacias: 0 });       // la meta es de cobros: cuenta toda la plata que entró
assert.deepEqual(paraLaMeta({ meta: 1000, valor: 400, cobrado: 900, horas: 4, diasQuedan: 1 }), { falta: 100, horas: 1, porDia: 1 });
assert.deepEqual([5, 6, 16, 17, 19, 20].map(momentoDe), ['noche', 'dia', 'dia', 'tarde', 'tarde', 'noche']);
assert.deepEqual([5, 6, 13, 20].map(saludoDe), ['Buenas noches', 'Buen día', 'Buenas tardes', 'Buenas noches']);
assert.deepEqual([1, 14, 15, 78, 700].map((n) => horasPorPunto(n)), [1, 1, 2, 10, 50]);
const ds = [1, 2, 3, 4].map((n) => ({ d: `2027-02-0${n}`, h: n === 2 ? 0 : 5 - n, dom: n === 2 }));
assert.equal(diaVacio(ds, '2027-02-01', '2027-02-15').d, '2027-02-04');   // no propone el domingo
assert.equal(diaVacio(ds, '2027-02-04', '2027-02-15'), null);
const c = columnas(ds, { W: 400, hasta: 1, hoyI: 0, modo: 'puntos', color: '#000' });
assert.equal((c.svg.match(/<circle/g) || []).length, 4 + 2 + 1); assert.equal((c.svg.match(/fill="none"/g) || []).length, 3);   // lo reservado va hueco
console.log('Listo: tablero');
