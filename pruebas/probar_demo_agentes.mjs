// Quién pagó, costos y precio, y el asistente que mueve horas: las cuentas y cómo entiende los pedidos.
import assert from 'node:assert/strict';
import { calcularCostos, precioNuevo, compararGastos } from '../web/js/costos.js';
import { crearCuentas, celular } from '../web/js/acceso.js';
import { revisarSemana } from '../web/js/control-semanal.js';
import { agruparPagos, compensarFijos } from '../web/js/quien-pago.js';
import { entenderPedido, buscarOrigen, fechaDestino } from '../web/js/mi-asistente.js';
import { avisoCorto, revisarAcuerdos } from '../web/js/control-whatsapp.js';
import { sumarDias, diaSemana } from '../web/js/comun.js';

// ---- costos
let r = calcularCostos({ gastos: 900000, horas: 200, facturado: 1800000, ganancia: 1100000, capacidad: 2000 });
assert.equal(r.minimo, 4500); assert.equal(r.actual, 9000); assert.equal(r.necesario, 10000); assert.equal(r.sugerido, 10000);
assert.equal(r.queda, 900000); assert.equal(r.horasEquilibrio, 100); assert.equal(r.horasObjetivo, 223); assert.equal(r.ocupacion, 10);
assert.equal(precioNuevo(8500, r), 9500); // 9444 → siempre hacia arriba
assert.equal(r.quedaCon(10000, 200), 1100000);
r = calcularCostos({ gastos: 900000, horas: 200, facturado: 1800000, ganancia: 500000 });
assert.equal(r.sube, false); assert.equal(r.sugerido, 9000); assert.equal(precioNuevo(8500, r), 8500); // no propone bajar
r = calcularCostos({ gastos: 800000, extra: 100000, impuestos: 10, horas: 200, facturado: 1800000 });
assert.equal(r.minimo, 5000); assert.equal(r.queda, 720000);
r = calcularCostos({ gastos: 1000, horas: 0, facturado: 0 }); assert.equal(r.sugerido, null); assert.equal(r.sube, false);
assert.deepEqual(compararGastos([{ concepto: 'Luz', importe: 110 }], [{ concepto: 'Luz', importe: 100 }, { concepto: 'Gas', importe: 5 }]),
  [{ concepto: 'Luz', hoy: 110, antes: 100, cambio: 10 }, { concepto: 'Gas', hoy: 0, antes: 5, cambio: null }]);

// ---- quién pagó
const prof = (id, nombre) => ({ profesional_id: id, profesionales: { nombre }, consultorios: { nombre: 'C1' } });
const d = agruparPagos({ hoy: '2027-01-15', periodo: '2027-01', restar: (f, n) => sumarDias(f, -n),
  reservas: [{ id: 1, ...prof(1, 'Ana'), fecha: '2027-01-10', horas: [9], precio_total: 100, estado: 'confirmada' },
    { id: 2, ...prof(1, 'Ana'), fecha: '2027-01-20', horas: [9], precio_total: 50, estado: 'pendiente' },
    { id: 3, ...prof(2, 'Beto'), fecha: '2027-01-12', horas: [9], precio_total: 80, estado: 'confirmada' },
    { id: 4, ...prof(3, 'Caro'), fecha: '2027-01-12', horas: [9], precio_total: 80, estado: 'cancelada' },
    { id: 5, ...prof(3, 'Caro'), fecha: '2027-01-12', horas: [9], precio_total: 80, estado: 'confirmada', origen: 'excel' }],
  pagos: [{ reserva_id: 1, monto: 40 }, { reserva_id: 3, monto: 80 }, { reserva_id: 2, monto: 50, anulado: true }],
  fijos: [{ id: 9, ...prof(2, 'Beto'), dia_semana: 1, horas: [10] }, { id: 8, ...prof(4, 'Dani'), dia_semana: 1, horas: [10], pagar_hasta: '2027-01-20' }],
  cuentas: [{ fijo_id: 9, debe: 200, pagado: 200 }, { fijo_id: 8, debe: 300, pagado: 0 }] });
assert.deepEqual(d.deben.map((g) => [g.nombre, g.falta, g.vencido]), [['Ana', 110, true], ['Dani', 300, false]]);
assert.deepEqual(d.pagaron.map((g) => [g.nombre, g.pagado]), [['Beto', 280]]);
assert.equal(d.cobrado, 320); assert.equal(d.falta, 410); assert.equal(d.vencido, 60);

// Pagó de más en un fijo: cubre el otro suyo, no el de otra persona
assert.deepEqual([...compensarFijos([{ id: 1, profesional_id: 1 }, { id: 2, profesional_id: 1 }, { id: 3, profesional_id: 2 }],
  [{ fijo_id: 1, debe: 100, pagado: 130 }, { fijo_id: 2, debe: 50, pagado: 0 }, { fijo_id: 3, debe: 50, pagado: 0 }])], [[1, 0], [2, 20], [3, 50]]);

// ---- control semanal: semana del lunes 11 al domingo 17/1, mirada el 18/1
const sem = (extra) => revisarSemana({ desde: '2027-01-11', hasta: '2027-01-17', hoy: '2027-01-18', diaSemana, sumarDias, excepciones: [], fijos: [], pagos: [], reservas: [], cuentas: new Map(), ...extra });
const res = (id, p, fecha, estado = 'confirmada') => ({ id, ...prof(p, `P${p}`), fecha, horas: [9], precio_total: 100, estado });
let w = sem({ reservas: [res(1, 1, '2027-01-11'), res(2, 1, '2027-01-12'), res(3, 2, '2027-01-13'), res(4, 3, '2027-01-14', 'cancelada'), res(5, 3, '2027-01-08'), res(6, 3, '2027-01-18')],
  pagos: [{ reserva_id: 1, monto: 60 }, { reserva_id: 3, monto: 100 }] });
assert.deepEqual([w.usados, w.pagos, w.alarmas.map((g) => [g.id, g.falta]), w.antes.map((g) => [g.id, g.falta])], [3, 1, [[1, 140]], [[3, 100]]]);
// Fijo sin pagar: alarma solo si ya pasó el día límite, y el mes se cuenta una vez
const fijoL = { id: 7, ...prof(4, 'P4'), dia_semana: 1, horas: [9], desde: '2026-12-01' }, ct = new Map([['2027-01', [{ fijo_id: 7, debe: 400, pagado: 100 }]]]);
w = sem({ fijos: [fijoL], cuentas: ct }); assert.deepEqual([w.usados, w.aTiempo, w.alarmas.map((g) => g.falta)], [1, 0, [300]]);
w = sem({ fijos: [{ ...fijoL, pagar_hasta: '2027-01-20' }], cuentas: ct }); assert.deepEqual([w.usados, w.aTiempo, w.alarmas.length], [1, 1, 0]);
w = sem({ fijos: [fijoL], cuentas: ct, excepciones: [{ fijo_id: 7, fecha: '2027-01-11' }] }); assert.equal(w.usados, 0);

// ---- entender el pedido (sábado 2/1/2027)
const hoy = '2027-01-02', e = (t) => entenderPedido(t, { hoy });
const mis = [{ id: 1, fecha: '2027-01-07', horas: [17, 18] }, { id: 2, fecha: '2027-01-08', horas: [9] }];
const caso = (t, id, fecha, resto) => {
  const x = e(t); assert.equal(x.intencion, 'mover', t);
  const o = buscarOrigen(x.origen, mis); assert.deepEqual(o.map((y) => y.id), id, t);
  assert.equal(fechaDestino(x.destino, { hoy, desde: o[0]?.fecha }), fecha, t);
  assert.deepEqual({ hora: x.hora, franja: x.franja }, { hora: null, franja: null, ...resto }, t);
};
caso('Quiero mover mi reserva de 9 a 10 para el día siguiente a la tarde', [2], '2027-01-09', { franja: 'tarde' });
caso('mover lo del jueves al viernes a la tarde', [1], '2027-01-08', { franja: 'tarde' });
caso('El viernes no puedo, pasamelo al lunes a la mañana', [2], '2027-01-04', { franja: 'manana' });
caso('cambiar el turno del viernes al 12/1 a las 15', [2], '2027-01-12', { hora: 15 });
caso('cambiar lo del jueves para mañana', [1], '2027-01-03', {});
caso('pasar la de las 9 para el martes de 4 a 5', [2], '2027-01-05', { hora: 16 });
caso('quiero mover una hora', [1, 2], null, {});
let x = e('Necesito 2 horas el martes a la mañana');
assert.equal(x.intencion, 'reservar'); assert.equal(x.dur, 2); assert.equal(x.franja, 'manana'); assert.equal(fechaDestino(x.destino, { hoy }), '2027-01-05');
x = e('reservar mañana de 15 a 17'); assert.equal(fechaDestino(x.destino, { hoy }), '2027-01-03'); assert.equal(x.hora, 15); assert.equal(x.dur, 2);
assert.equal(e('hola').intencion, null);
assert.equal(e('mover al 31/2').destino.fecha, undefined);
// El día siguiente a un sábado es lunes: los domingos está cerrado
assert.equal(fechaDestino({ siguiente: true }, { hoy, desde: '2027-01-09' }), '2027-01-11');

// ---- control de WhatsApp: lo acordado por chat contra lo cargado
const T = (profesional_id, fecha, horas, consultorio_id) => ({ profesional_id, nombre: `P${profesional_id}`, fecha, horas, consultorio_id });
const A = (id, x, tipo = 'reserva', antes) => ({ id, tipo, antes, comprobante: { monto: 1 }, ...x });
const ver = (acuerdos, cargados) => revisarAcuerdos({ acuerdos, cargados, consultorios: [1, 2], hoy }).map((y) => y.estado);
const F = '2027-01-08', G = '2027-01-09';
assert.deepEqual(ver([A(1, T(1, F, [9], 1))], [T(1, F, [9, 10], 1)]), ['ok']);
assert.deepEqual(ver([A(1, T(1, F, [9], null))], [T(1, F, [9], 2)]), ['ok']);                      // sin consultorio pedido
assert.deepEqual(ver([A(1, T(1, F, [9], 1))], []), ['falta']);
assert.deepEqual(ver([A(1, T(1, F, [9], 1))], [T(2, F, [8, 9], 1)]), ['pisa']);
assert.deepEqual(ver([A(1, T(1, F, [9], 1))], [T(2, F, [10], 1), T(2, F, [9], 2), T(2, G, [9], 1)]), ['falta']); // otra hora, otro lugar, otro día
assert.deepEqual(ver([A(1, T(1, F, [9], null))], [T(2, F, [9], 1), T(3, F, [9], 2)]), ['pisa']);    // no queda ninguno
assert.deepEqual(ver([A(1, T(1, F, [10], 1))], [T(1, F, [9], 1)]), ['distinta']);
assert.deepEqual(ver([A(1, T(1, F, [9], 1))], [T(1, F, [9], 2)]), ['distinta']);
assert.deepEqual(ver([A(1, T(1, F, [9, 10], 1))], [T(1, F, [9], 1)]), ['distinta']);               // falta una hora
assert.deepEqual(ver([A(1, T(1, F, [9], 1)), A(2, T(2, F, [9], 1))], []), ['pisa', 'pisa']);        // prometida dos veces
assert.deepEqual(ver([A(1, T(1, F, [9], 1), 'cancela')], [T(1, F, [9], 1)]), ['sigue']);
assert.deepEqual(ver([A(1, T(1, F, [9], 1), 'cancela')], [T(2, F, [9], 1)]), ['ok']);
assert.deepEqual(ver([A(1, T(1, G, [15], 1), 'mueve', { fecha: F, horas: [9] })], [T(1, G, [15], 1), T(1, F, [9], 1)]), ['sigue']);
assert.deepEqual(ver([A(1, T(1, G, [15], 1), 'mueve', { fecha: F, horas: [9] })], [T(1, G, [15], 1)]), ['ok']);
assert.deepEqual(ver([A(1, T(1, '2027-01-01', [9], 1))], []), []);                                  // ya pasó
// ---- supervisor de horas: fijos pedidos por chat, comprobante y avisos
const S4 = ['2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29'], rev = (acuerdos, cargados) => revisarAcuerdos({ acuerdos, cargados, consultorios: [1, 2, 6], hoy });
const fijo = (id, p, c) => ({ id, tipo: 'fijo', comprobante: { monto: 1 }, fechas: S4, ...T(p, S4[0], [9], c) }), Fj = (p, f, c) => ({ ...T(p, f, [9], c), fijo: true });
let v = rev([fijo(1, 1, 1)], []);
assert.equal(v.length, 1); assert.equal(v[0].estado, 'falta');
assert.equal(rev([fijo(1, 1, 1)], [Fj(1, S4[1], 1)])[0].estado, 'ok');                                                    // una semana libre no lo vuelve "sin cargar"
assert.notEqual(rev([fijo(1, 1, 1)], [T(1, S4[0], [9], 1)])[0].estado, 'ok');                                             // una reserva suelta no es un fijo
v = rev([fijo(1, 1, 1)], [T(2, S4[2], [9], 1)]);                                                                            // choca la tercera semana
assert.equal(v[0].estado, 'pisa'); assert.equal(v[0].fecha, S4[2]); assert.deepEqual(v[0].libres, [2, 6]);
// sin comprobante no está reservado: no avisa ni le discute la hora a quien sí lo mandó
const sin = { comprobante: null };
v = rev([A(1, { ...T(1, F, [9], 1), ...sin })], []); assert.equal(v[0].estado, 'sinpago');
assert.equal(rev([A(1, { ...T(1, F, [9], 1), ...sin })], [T(2, F, [9], 1)])[0].estado, 'sinpago');
v = rev([A(1, { ...T(1, F, [9], 1), ...sin }), A(2, T(2, F, [9], 1))], []); assert.deepEqual(v.map((x) => x.estado), ['sinpago', 'falta']);
v = rev([{ ...fijo(1, 1, 1), ...sin }], []); assert.equal(v[0].estado, 'sinpago');
assert.equal(rev([A(1, { ...T(1, F, [9], 1), ...sin })], [T(1, F, [9], 1)])[0].estado, 'ok');         // ya la cargó el equipo
assert.equal(rev([A(1, { ...T(1, F, [9], 1), ...sin }, 'cancela')], [T(1, F, [9], 1)])[0].estado, 'sigue');
assert.equal(rev([A(1, { ...T(1, G, [15], 1), ...sin }, 'mueve', { fecha: F, horas: [9] })], [])[0].estado, 'falta'); // lo movido ya estaba pago
const corto = (acuerdos, cargados) => avisoCorto(rev(acuerdos, cargados)[0], 'viernes 8 de ene · 9 a 10', 'C1');
assert.match(corto([A(1, T(1, F, [9], 1))], [T(2, F, [9], 1)]), /se está pisando: P1, .*Ya la tiene P2/);
assert.match(corto([A(1, T(1, F, [9], 1)), A(2, T(2, F, [9], 1))], []), /También mandó el comprobante P2/);
assert.match(corto([A(1, T(1, F, [9], 1))], []), /no está en la agenda/); assert.match(corto([A(1, T(1, F, [9], 1), 'cancela')], [T(1, F, [9], 1)]), /canceló/);
// ---- ingreso con clave y recuperarla sin ayuda
let reloj = 0;
const cta = crearCuentas({ cuentas: new Map([['1141234567', { nombre: 'Ana María Núñez', clave: 'vieja123' }], ['2215556666', { nombre: 'Beto Paz', clave: null }]]), ahora: () => reloj, codigoNuevo: () => '123456' });
assert.equal(cta.entrar('+54 9 11 4123-4567', 'vieja123'), '');
assert.equal(cta.entrar('1141234567', 'x'), cta.entrar('1199999999', 'x'));        // no revela qué celulares están cargados
assert.notEqual(cta.entrar('2215556666', null), '');                              // sin clave creada no entra
assert.equal(cta.pedirCodigo('1199999999'), null);
assert.equal(cta.pedirCodigo('1141234567'), '123456');
assert.match(cta.cambiarClave('1141234567', '123456', 'corta'), /8 caracteres/);
assert.match(cta.cambiarClave('1141234567', '000000', 'nueva1234'), /no sirve/);
assert.match(cta.cambiarClave('2215556666', '123456', 'nueva1234'), /no sirve/); // el código de otra persona
assert.equal(cta.cambiarClave('1141234567', '123 456', 'nueva1234'), '');
assert.match(cta.cambiarClave('1141234567', '123456', 'otra12345'), /no sirve/);     // se usa una sola vez
assert.notEqual(cta.entrar('1141234567', 'vieja123'), ''); assert.equal(cta.entrar('1141234567', 'nueva1234'), '');
cta.pedirCodigo('1141234567'); reloj += 11 * 60000; assert.match(cta.cambiarClave('1141234567', '123456', 'nueva1234'), /venció/);
for (let i = 0; i < 5; i++) cta.entrar('1141234567', 'mal');
assert.match(cta.entrar('1141234567', 'nueva1234'), /Demasiados/);
cta.pedirCodigo('1141234567'); assert.equal(cta.cambiarClave('1141234567', '123456', 'nueva1234'), ''); assert.equal(cta.entrar('1141234567', 'nueva1234'), '');
// Google u Outlook: con el celular de otro entra a una cuenta vacía; solo el equipo la une
assert.equal(cta.datosSocial('google:1'), null);
cta.crearSocial('google:1', 'Ana Núñez', '11 4123-4567');
assert.deepEqual(cta.datosSocial('google:1'), { cel: 'google:1', nombre: 'Ana Núñez', nueva: true, porUnir: 'google:1' });
cta.crearSocial('google:1', 'Otra Vez', '1100000000'); assert.equal(cta.datosSocial('google:1').nombre, 'Ana Núñez');
assert.deepEqual(cta.unir('google:1'), cta.datosDe('1141234567')); assert.equal(cta.unir('google:1'), null);
cta.crearSocial('outlook:2', 'Leo Sosa', '11 7777-8888'); assert.equal(cta.datosSocial('outlook:2').porUnir, null); assert.equal(cta.unir('outlook:2'), null);
assert.equal(cta.pedirCodigo('1177778888'), null);   // un celular sin verificar no queda tomado: su dueño puede registrarlo
for (const c of ['11 4123-4567', '011 15 4123 4567', '11 15 4123 4567', '+54 9 11 4123 4567', '5491141234567']) assert.equal(celular(c), '1141234567', c);
assert.equal(celular('0221 15 555 6666'), '2215556666');
assert.equal(cta.pedirCodigo('1141234567', 'nuñez ana'), '123456');      // sin acentos, sin segundo nombre, al revés
// Cargado con otro nombre: aun con el código, no entra a la cuenta de otra persona ni le cambia la clave
cta.pedirCodigo('1141234567', 'Beto Paz'); assert.match(cta.cambiarClave('1141234567', '123456', 'intruso123'), /otro nombre/);
assert.equal(cta.entrar('1141234567', 'nueva1234'), ''); assert.notEqual(cta.entrar('1141234567', 'intruso123'), '');
// Ya cargado sin clave: la crea y queda con sus datos. Alguien nuevo: se crea la cuenta recién con el código bien puesto.
cta.pedirCodigo('2215556666', 'beto paz'); assert.equal(cta.cambiarClave('2215556666', '123456', 'beto12345'), ''); assert.equal(cta.datosDe('2215556666').nueva, false);
cta.pedirCodigo('1133334444', 'Nora Gil'); assert.match(cta.cambiarClave('1133334444', '999999', 'nora12345'), /no sirve/); assert.notEqual(cta.entrar('1133334444', 'nora12345'), '');
assert.equal(cta.cambiarClave('1133334444', '123456', 'nora12345'), ''); assert.equal(cta.entrar('1133334444', 'nora12345'), '');
assert.deepEqual(cta.datosDe('11 3333-4444'), { cel: '1133334444', nombre: 'Nora Gil', nueva: true });
console.log('Listo: quién pagó, costos y precio, mover horas y control de WhatsApp');
