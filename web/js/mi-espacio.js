// "Mi espacio" del profesional (DEMO): reservar logueado, mis reservas con cambiar/cancelar
// (política de 72 h y saldo a favor), repetir desde el historial, pasarse a horario fijo y
// "avisame si se libera". Los datos del profesional son de prueba y viven solo en esta página;
// la disponibilidad y los precios salen del simulador de siempre.
import { crearCliente, esc, pesos, hoyAR, horaAR, sumarDias, diaSemana, fechaLarga, fechaCorta, horaTxt, rangos, precioHora, DIAS } from './comun.js';
import { crearAcceso } from './acceso.js';
import { crearAsistenteEspacio } from './mi-asistente.js';
import { CATALOGO, POLITICA, personas } from './catalogo.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const foto = (c) => `img/consultorios/${CATALOGO[c]?.fotos[0] || 'c1-a'}-chica.jpg`;
const nombreC = (c) => CATALOGO[c]?.corto || `Consultorio ${c}`;
const DIAS_PL = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
const horasDe = (h, n) => Array.from({ length: n }, (_, i) => h + i);

const sb = await crearCliente();
const cfg = {}; let precios = [];
const P = (mod, hs, f) => hs.reduce((t, h) => t + precioHora(precios, cfg, mod, h, f), 0);
const apertura = () => Number(cfg.hora_apertura || 8), cierre = () => Number(cfg.hora_cierre || 21), corte = () => Number(cfg.hora_fin_manana || 13);
// Horas que faltan para un turno (hora de Argentina)
const faltanHoras = (f, h) => (Date.parse(`${f}T${String(h).padStart(2, '0')}:00:00-03:00`) - Date.now()) / 36e5;
const proximoDia = (d, desde = sumarDias(hoyAR(), 1)) => { let f = desde; while (diaSemana(f) !== d) f = sumarDias(f, 1); return f; };

// ---------------------------------------------------------------- datos de prueba del profesional
const yo = { cel: null, nombre: '', nueva: false };
const st = {};
// Quien recién crea su cuenta arranca sin nada. Laura además tiene un horario fijo, para ver los dos tipos juntos.
function datosIniciales() {
  Object.assign(st, { saldo: 0, saldoVence: null, reservas: [], fijo: null, avisos: [], ultimoId: 100, tab: 'reservar', libre: null, cambios: [] });
  if (yo.nueva) return;
  const hoy = hoyAR();
  Object.assign(st, { saldo: 9000, saldoVence: sumarDias(hoy, 40) });
  if (yo.nombre === 'Laura Gómez') {
    const mes = cuentaFijo(2, [10, 11], proximoDia(2, `${hoy.slice(0, 8)}01`)).primerMes;
    st.fijo = { dia: 2, horas: [10, 11], cons: 5, desde: proximoDia(2, sumarDias(hoy, -56)), mesTotal: mes, mesPagado: mes, liberadas: [], efecto: {}, estado: 'pagada' };
  }
  // historial: varios jueves de 17 a 19 en el Consultorio 3 y algunas sueltas
  let j = hoy; while (diaSemana(j) !== 4) j = sumarDias(j, -1); if (j === hoy) j = sumarDias(j, -7);
  for (let i = 0; i < 6; i++) agregar({ fecha: sumarDias(j, -7 * i), horas: [17, 18], cons: 3, estado: 'pagada' });
  agregar({ fecha: sumarDias(j, -9), horas: [10], cons: 1, estado: 'pagada' });
  agregar({ fecha: sumarDias(j, -19), horas: [9, 10], cons: 5, estado: 'pagada' });
  // próximas: el jueves que viene (paga) y una en dos días (sin pagar)
  agregar({ fecha: proximoDia(4), horas: [17, 18], cons: 3, estado: 'pagada' });
  let d2 = sumarDias(hoy, 2); if (diaSemana(d2) === 7) d2 = sumarDias(d2, 1);
  agregar({ fecha: d2, horas: [15], cons: 2, estado: 'pendiente' });
  // una paga para mañana: ya no se puede cambiar (menos de 48 h)
  let d1 = sumarDias(hoy, 1); if (diaSemana(d1) === 7) d1 = sumarDias(d1, 1);
  agregar({ fecha: d1, horas: [8], cons: 4, estado: 'pagada' });
  // y una paga, de 9 a 10, para probar el cambio con el asistente
  let d5 = sumarDias(hoy, 5); while ([4, 7].includes(diaSemana(d5)) || d5 === d2) d5 = sumarDias(d5, 1);
  agregar({ fecha: d5, horas: [9], cons: 1, estado: 'pagada' });
  // un aviso pedido: el viernes que viene a las 18
  st.avisos.push({ id: ++st.ultimoId, fecha: proximoDia(5), hora: 18, dur: 1, cons: 3 });
}
function agregar(r) {
  const x = { id: ++st.ultimoId, precio: P('suelta', r.horas, r.fecha), ...r };
  st.reservas.push(x); return x;
}
const proximas = () => st.reservas.filter((r) => r.estado !== 'cancelada' && r.fecha >= hoyAR()).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horas[0] - b.horas[0]);
const pasadas = () => st.reservas.filter((r) => r.estado !== 'cancelada' && r.fecha < hoyAR()).sort((a, b) => b.fecha.localeCompare(a.fecha));

// Fijo = su lugar todas las semanas. Flotante = una reserva por día y hora. Cada uno con su color en toda la página.
const pillTipo = (r) => (r.tipo === 'fijo' ? '<span class="tipo fijo">Fijo</span>' : '<span class="tipo flotante">Flotante</span>');
function semanasFijo(n) {
  const f = st.fijo, l = []; if (!f || f.estado === 'pedido') return l;   // hasta que el equipo confirma, todavía no es suyo
  for (let d = proximoDia(f.dia, hoyAR()); l.length < n; d = sumarDias(d, 7)) if (d >= f.desde) l.push({ tipo: 'fijo', fecha: d, horas: f.horas, cons: f.cons, estado: f.estado, liberada: f.liberadas.includes(d) });
  return l;
}
const ordenar = (l) => l.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horas[0] - b.horas[0]);
// Todo lo que tiene por delante: flotantes y las próximas semanas del fijo
const agenda = () => ordenar([...proximas(), ...semanasFijo(4)]);

// ---------------------------------------------------------------- disponibilidad (simulador)
const libres = new Map(); const cargado = new Set(); const libresFijo = new Map();
async function asegurar(desde, hasta) {
  let falta = false;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) if (!cargado.has(f)) { falta = true; break; }
  if (!falta) return;
  const { data } = await sb.rpc('disponibilidad', { p_desde: desde, p_hasta: hasta });
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) { cargado.add(f); libres.set(f, new Map()); }
  for (const r of data || []) { const m = libres.get(r.fecha); if (!m.has(r.hora)) m.set(r.hora, new Set()); m.get(r.hora).add(r.consultorio_id); }
}
// Libre para mí: lo dice el simulador y no choca con otra reserva mía
const mia = (f, h, c) => st.reservas.some((r) => r.estado !== 'cancelada' && r.fecha === f && r.cons === c && r.horas.includes(h))
  || (st.fijo && st.fijo.dia === diaSemana(f) && f >= st.fijo.desde && st.fijo.cons === c && st.fijo.horas.includes(h) && !st.fijo.liberadas.includes(f));
const libre = (f, h, c) => !!libres.get(f)?.get(h)?.has(c) && !mia(f, h, c);
async function asegurarFijo(d) {
  if (libresFijo.has(d)) return;
  const { data } = await sb.rpc('disponibilidad_fijo', { p_dia: d, p_desde: proximoDia(d) });
  const m = new Map(); for (const r of data || []) { if (!m.has(r.hora)) m.set(r.hora, new Set()); m.get(r.hora).add(r.consultorio_id); }
  libresFijo.set(d, m);
}

// ---------------------------------------------------------------- ventana y avisos
function abrir(html) { $('#hoja').innerHTML = `<button type="button" class="cerrar" aria-label="Cerrar">×</button>${html}`; $('#capa').classList.remove('oculto'); $('#hoja .cerrar').onclick = cerrar; }
function cerrar() { $('#capa').classList.add('oculto'); }
$('#capa').addEventListener('click', (e) => { if (e.target.id === 'capa') cerrar(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
let tToast;
function toast(t) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.append(el); } el.textContent = t; el.classList.remove('oculto'); clearTimeout(tToast); tToast = setTimeout(() => el.classList.add('oculto'), 3200); }

// ---------------------------------------------------------------- encabezado y próxima reserva
function pintarCabecera() {
  $('#hola').textContent = `Hola ${yo.nombre.split(' ')[0]}`;
  $('#por-unir').innerHTML = yo.porUnir ? `<p class="nota alerta">Ese celular ya figura en Psico Studios. Estamos confirmando que sos vos para mostrarte tus reservas anteriores. Mientras tanto, ya podés reservar.</p>
    <div class="ac-mail" style="margin:0 0 14px"><small>Demo: lo que harían ustedes desde el panel</small><br><button class="lnk" id="unir">Confirmar que es la misma persona</button></div>` : '';
  $('#unir')?.addEventListener('click', () => {
    const hechas = st.reservas, fijo = st.fijo, avisos = st.avisos, tab = st.tab;   // lo que hizo mientras esperaba no se pierde
    Object.assign(yo, { porUnir: null }, acceso.unir(yo.porUnir)); datosIniciales(); st.tab = tab;
    hechas.forEach((r) => agregar({ ...r, id: ++st.ultimoId })); st.fijo ||= fijo; st.avisos.push(...avisos.map((a) => ({ ...a, id: ++st.ultimoId })));
    toast('Listo: ya ve sus reservas anteriores.'); refrescar(); buscar();
  });
  $('#saldo-cab').textContent = st.saldo ? `Saldo a favor ${pesos(st.saldo)}` : 'Sin saldo a favor';
  const p = agenda().find((r) => !r.liberada);
  $('#proxima').innerHTML = p ? `<div class="tarjeta proxima tipo-${p.tipo || 'flotante'}"><img src="${foto(p.cons)}" alt="">
      <div class="txt">${pillTipo(p)} <small class="suave">Tu próxima reserva</small><div style="font:700 1.05rem var(--f-tit)">${esc(fechaLarga(p.fecha))} · ${esc(rangos(p.horas))}</div>
        <div class="suave">${esc(nombreC(p.cons))} · ${p.tipo && p.estado === 'pendiente' ? '<span class="pill alerta">Falta pagar el mes</span>' : pillEstado(p)}</div></div>
      <button class="btn btn-borde btn-chico" data-ir="reservas">Ver mis reservas</button></div>`
    : `<p class="suave" style="margin:4px 0 14px">${yo.nueva ? 'Tu cuenta ya está lista. ' : ''}Podés alquilar de dos maneras:</p><div class="modos">
      <div class="tarjeta tipo-flotante"><span class="tipo flotante">Flotante</span><p>Reservás un día y una hora cuando lo necesitás. Se paga cada reserva.</p><button class="btn btn-rosa btn-chico" data-ir="reservar">Reservar una hora</button></div>
      <div class="tarjeta tipo-fijo"><span class="tipo fijo">Fijo</span><p>El mismo día y hora todas las semanas, guardado para vos. Se paga por mes.</p><button class="btn btn-azul btn-chico" data-ir="fijo">Elegir mi horario fijo</button></div></div>`;
  $$('#proxima [data-ir]').forEach((b) => (b.onclick = () => { irA(b.dataset.ir); $('.tabs').scrollIntoView({ behavior: 'smooth' }); }));
  $('#n-avisos').textContent = st.avisos.length; $('#n-avisos').classList.toggle('oculto', !st.avisos.length);
  pintarLibre();
}
const pillEstado = (r) => (r.estado === 'pagada' ? '<span class="pill ok">Pagada</span>' : r.estado === 'revision' ? '<span class="pill info">Comprobante en revisión</span>'
  : `<span class="pill alerta">Falta pagar ${pesos(r.falta ?? r.precio)}</span>`);
function irA(tab) {
  st.tab = tab;
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
  $$('[data-vista]').forEach((s) => s.classList.toggle('oculto', s.dataset.vista !== tab));
  ({ reservar: () => {}, reservas: pintarReservas, fijo: pintarFijo, avisos: pintarAvisos, asistente: () => asistente.pintar() })[tab]();
}
$$('.tabs button').forEach((b) => (b.onclick = () => irA(b.dataset.tab)));
function refrescar() { pintarCabecera(); irA(st.tab); }

// ---------------------------------------------------------------- reservar (logueado: sin cargar datos)
const busq = { fecha: null, hora: 17, dur: 2, cons: 0 };
function pintarFiltros() {
  $('#b-fecha').min = hoyAR(); $('#b-fecha').value = busq.fecha;
  $('#b-hora').innerHTML = horasDe(apertura(), cierre() - apertura()).map((h) => `<option value="${h}">${horaTxt(h)}</option>`).join('');
  $('#b-hora').value = String(busq.hora); $('#b-dur').value = String(busq.dur);
  $('#b-cons').innerHTML = '<option value="0">Todos</option>' + Object.keys(CATALOGO).map((c) => `<option value="${c}">${esc(nombreC(Number(c)))}</option>`).join('');
  $('#b-cons').value = String(busq.cons);
}
async function buscar() {
  busq.fecha = $('#b-fecha').value; busq.hora = Number($('#b-hora').value); busq.dur = Number($('#b-dur').value); busq.cons = Number($('#b-cons').value);
  const f = busq.fecha, hs = horasDe(busq.hora, busq.dur).filter((h) => h < cierre());
  if (diaSemana(f) === 7) { $('#resultados').innerHTML = '<p class="nota alerta">Los domingos está cerrado.</p>'; return; }
  await asegurar(f, f);
  const lista = Object.keys(CATALOGO).map(Number).filter((c) => !busq.cons || c === busq.cons);
  const precio = P('suelta', hs, f);
  $('#resultados').innerHTML = `<div class="grilla">${lista.map((c) => {
    const ok = hs.length === busq.dur && hs.every((h) => libre(f, h, c));
    const esperando = st.avisos.some((a) => a.fecha === f && a.hora === busq.hora && a.cons === c);
    return `<article class="card ${ok ? '' : 'ocupado'}"><img src="${foto(c)}" alt="">
      <div class="c"><div class="precio">${pesos(precio)} <small>por ${hs.length} ${hs.length === 1 ? 'hora' : 'horas'}</small></div>
        <strong>${esc(nombreC(c))}</strong><span class="suave">${esc(personas(CATALOGO[c].capacidad))}</span>
        ${ok ? `<button class="btn btn-azul btn-chico" data-reservar="${c}">Reservar ${esc(rangos(hs))}</button>`
          : esperando ? '<span class="pill info" style="margin-top:auto">Te avisamos si se libera</span>'
          : `<span class="suave" style="font-size:.9rem">Ocupado en ese horario</span><button class="btn btn-borde btn-chico" data-avisar="${c}">Avisame si se libera</button>`}</div></article>`;
  }).join('')}</div>`;
  $$('[data-reservar]').forEach((b) => (b.onclick = () => confirmarReserva(f, hs, Number(b.dataset.reservar))));
  $$('[data-avisar]').forEach((b) => (b.onclick = () => {
    st.avisos.push({ id: ++st.ultimoId, fecha: f, hora: busq.hora, dur: busq.dur, cons: Number(b.dataset.avisar) });
    toast(`Listo: si se libera el ${fechaCorta(f)} a las ${horaTxt(busq.hora)}, te avisamos por mail.`);
    pintarCabecera(); buscar();
  }));
}
$('#f-buscar').onsubmit = (e) => { e.preventDefault(); $('#repetir-aviso').innerHTML = ''; buscar(); };

// Pago: primero el saldo a favor; el resto por transferencia con la captura
function bloquePago(total) {
  const usa = Math.min(st.saldo, total), resto = total - usa;
  return `<div class="resumen"><div><span>Total</span><b>${pesos(total)}</b></div>
      ${usa ? `<div><span>Saldo a favor</span><b style="color:var(--verde)">− ${pesos(usa)}</b></div>` : ''}
      <div class="tot"><span>${resto ? 'A transferir' : 'Queda pago'}</span><span>${pesos(resto)}</span></div></div>
    ${resto ? `<div class="opciones">
        <label><input type="radio" name="pago" value="ahora" checked><span><strong>Subo la captura ahora</strong><br><small class="suave">Alias: psicostudios.demo · se confirma cuando la revisamos</small></span></label>
        <label><input type="radio" name="pago" value="despues"><span><strong>Pago después</strong><br><small class="suave">El horario queda guardado un rato; si no llega el pago, se libera</small></span></label>
      </div>` : ''}`;
}
function cobrar(total) {
  const usa = Math.min(st.saldo, total), resto = total - usa;
  st.saldo -= usa;
  const modo = $('input[name="pago"]:checked')?.value;
  return { estado: !resto ? 'pagada' : modo === 'ahora' ? 'revision' : 'pendiente', falta: resto, usa };
}
function confirmarReserva(f, hs, c, despues) {
  const total = P('suelta', hs, f);
  abrir(`<h2>Confirmá tu reserva</h2>
    <p style="margin:0">${pillTipo({})} <strong>${esc(nombreC(c))}</strong> · ${esc(fechaLarga(f))} · ${esc(rangos(hs))}</p>
    <p class="suave" style="margin:4px 0 0">Ya tenemos tus datos: no hace falta cargar nada.</p>
    ${bloquePago(total)}
    <p class="nota alerta">${esc(POLITICA.corta)}</p>
    <button class="btn btn-azul btn-bloque" id="ok">Confirmar reserva</button>`);
  $('#ok').onclick = () => {
    const pago = cobrar(total);
    agregar({ fecha: f, horas: hs, cons: c, estado: pago.estado, falta: pago.falta });
    cerrar(); despues?.();
    toast(pago.estado === 'pagada' ? 'Reservado y pagado con tu saldo a favor ✓' : pago.estado === 'revision' ? 'Reservado. Revisamos tu comprobante y te confirmamos ✓' : 'Reservado. Acordate de pagarlo para confirmarlo.');
    refrescar(); if (st.tab === 'reservar') buscar();
  };
}

// ---------------------------------------------------------------- mis reservas
function pintarReservas() {
  const prox = agenda(), pas = pasadas();
  const fila = (r, acciones) => `<div class="fila tipo-${r.tipo || 'flotante'}"><img src="${foto(r.cons)}" alt="">
    <div class="txt">${pillTipo(r)} <strong>${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</strong><br><span class="suave">${esc(nombreC(r.cons))}${r.precio ? ` · ${pesos(r.precio)}` : ''}</span> ${r.liberada ? '<span class="pill alerta">Hora liberada</span>' : r.tipo ? (r.estado === 'pagada' ? '<span class="pill ok">Mes pago</span>' : r.estado === 'revision' ? '<span class="pill info">Comprobante en revisión</span>' : '<span class="pill alerta">Falta pagar el mes</span>') : acciones ? pillEstado(r) : ''}</div>
    <div class="acc">${acciones || ''}</div></div>`;
  const porMes = new Map();
  for (const r of pas) { const m = r.fecha.slice(0, 7); if (!porMes.has(m)) porMes.set(m, []); porMes.get(m).push(r); }
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  $('#mis-reservas').innerHTML = `<h2 style="font-size:1.15rem;margin-bottom:2px">Próximas</h2><p class="suave" style="margin:0 0 10px">Podés cambiar una reserva flotante hasta ${HORAS_CAMBIO} horas antes. ${esc(textoCambios())}</p>
    <p class="leyenda"><span><span class="tipo fijo">Fijo</span> tu lugar todas las semanas</span><span><span class="tipo flotante">Flotante</span> una reserva suelta</span></p>
    <div class="lista">${prox.length ? prox.map((r) => fila(r, r.tipo ? '<button class="btn btn-borde btn-chico" data-ver-fijo>Ver mi fijo</button>' : `${r.estado === 'pendiente' ? `<button class="btn btn-azul btn-chico" data-pagar="${r.id}">Pagar</button>` : ''}
        <button class="btn btn-borde btn-chico" data-cambiar="${r.id}">Cambiar</button><button class="btn btn-peligro btn-chico" data-cancelar="${r.id}">Cancelar</button>`)).join('')
      : '<p class="suave">No tenés reservas próximas.</p>'}</div>
    ${pas.length ? '<h2 style="font-size:1.15rem;margin:26px 0 0">Historial</h2>' : ''}
    ${[...porMes.entries()].map(([m, rs]) => `<div class="mes">${MES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)} · ${rs.reduce((t, r) => t + r.horas.length, 0)} horas</div>
      <div class="lista">${rs.map((r) => fila(r, `<button class="btn btn-rosa btn-chico" data-repetir="${r.id}">Repetir</button>`).replace(/<span class="pill[^>]*>[^<]*<\/span>/, '')).join('')}</div>`).join('')}`;
  $$('[data-ver-fijo]').forEach((b) => (b.onclick = () => irA('fijo')));
  $$('[data-pagar]').forEach((b) => (b.onclick = () => pagarReserva(Number(b.dataset.pagar))));
  $$('[data-cambiar]').forEach((b) => (b.onclick = () => cambiarReserva(Number(b.dataset.cambiar))));
  $$('[data-cancelar]').forEach((b) => (b.onclick = () => cancelarReserva(Number(b.dataset.cancelar))));
  $$('[data-repetir]').forEach((b) => (b.onclick = () => repetir(Number(b.dataset.repetir))));
}
const buscarRes = (id) => st.reservas.find((r) => r.id === id);
function pagarReserva(id) {
  const r = buscarRes(id), total = r.falta ?? r.precio;
  abrir(`<h2>Pagar tu reserva</h2><p style="margin:0">${esc(nombreC(r.cons))} · ${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</p>${bloquePago(total)}
    <button class="btn btn-azul btn-bloque" id="ok">Listo</button>`);
  $('#ok').onclick = () => { const p = cobrar(total); r.estado = p.estado; r.falta = p.falta; cerrar(); toast(p.estado === 'pagada' ? 'Pagada ✓' : 'Recibimos tu comprobante ✓'); refrescar(); };
}
function cancelarReserva(id) {
  const r = buscarRes(id), h = faltanHoras(r.fecha, r.horas[0]), pagado = r.precio - (r.falta ?? (r.estado === 'pendiente' ? r.precio : 0));
  const vence = fechaCorta(sumarDias(hoyAR(), 60));
  let nota, accion;
  if (!pagado) { nota = '<p class="nota ok">Todavía no la pagaste: se cancela sin costo y el horario queda libre para otro.</p>'; accion = 'Cancelar reserva'; }
  else if (h > 72) { nota = `<p class="nota ok">Faltan más de 72 horas: <strong>${pesos(pagado)}</strong> te quedan a favor para otra reserva, hasta el ${vence}.</p>`; accion = 'Cancelar y dejar el saldo a favor'; }
  else { nota = `<p class="nota no">Faltan menos de 72 horas: si la cancelás, no hay reintegro.</p>${noSePuedeMover(r) ? '' : `<p class="nota ok">Pero podés <strong>cambiarla de día</strong> sin perderla. ${esc(textoCambios())}</p>`}`; accion = 'Cancelar igual'; }
  abrir(`<h2>¿Cancelar esta reserva?</h2><p style="margin:0">${esc(nombreC(r.cons))} · ${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</p>${nota}
    <div style="display:flex;gap:8px;flex-wrap:wrap">${h <= 72 && pagado && !noSePuedeMover(r) ? '<button class="btn btn-azul" id="mejor-cambiar">Cambiarla de día</button>' : ''}
      <button class="btn btn-peligro" id="ok">${accion}</button><button class="btn btn-borde" id="no">Volver</button></div>`);
  $('#no').onclick = cerrar;
  $('#mejor-cambiar')?.addEventListener('click', () => cambiarReserva(id));
  $('#ok').onclick = () => {
    r.estado = 'cancelada';
    if (pagado && h > 72) { st.saldo += pagado; st.saldoVence = sumarDias(hoyAR(), 60); }
    cerrar(); toast(pagado && h > 72 ? `Cancelada. Tenés ${pesos(st.saldo)} a favor.` : 'Reserva cancelada.');
    avisarLiberado(r);
    refrescar();
  };
}
// Regla: se cambia hasta 48 h antes y hasta dos veces por mes por profesional. Después, la hora se paga igual. Cuenta el mes en que se hace el cambio, no el del turno.
const CAMBIOS_POR_MES = 2, HORAS_CAMBIO = 48;
const cambiosQuedan = () => Math.max(0, CAMBIOS_POR_MES - st.cambios.filter((f) => f.slice(0, 7) === hoyAR().slice(0, 7)).length);
const textoCambios = () => { const n = cambiosQuedan(); return n ? `Te ${n === 1 ? 'queda 1 cambio' : `quedan ${n} cambios`} este mes.` : 'Ya usaste tus 2 cambios de este mes.'; };
const noSePuedeMover = (r) => (faltanHoras(r.fecha, r.horas[0]) <= 0 ? 'Esa reserva ya empezó: no se puede mover.'
  : faltanHoras(r.fecha, r.horas[0]) < HORAS_CAMBIO ? `Faltan menos de ${HORAS_CAMBIO} horas para esa reserva: ya no se puede cambiar y la hora se paga igual.`
  : !cambiosQuedan() ? 'Ya usaste tus 2 cambios de este mes. El mes que viene vas a tener otros 2.' : '');
// Deja la reserva en el día, horas y consultorio nuevos, con la diferencia de precio a pagar o a favor
function aplicarCambio(r, f, hs, c) {
  const viejo = { ...r }, nuevo = P('suelta', hs, f), dif = nuevo - r.precio;
  st.cambios.push(hoyAR());
  Object.assign(r, { fecha: f, horas: hs, cons: c, precio: nuevo });
  if (r.estado === 'pendiente') { if (r.falta !== undefined) r.falta = Math.max(0, r.falta + dif); }   // sin pagar: cambia lo que debe, no hay saldo a favor
  else if (dif < 0) st.saldo += -dif;
  else if (dif > 0) { r.estado = 'pendiente'; r.falta = dif; }
  avisarLiberado(viejo);
}
// Cambiar: otro día u hora (misma duración)
function cambiarReserva(id) {
  const r = buscarRes(id), no = noSePuedeMover(r);
  if (no) { abrir(`<h2>No se puede cambiar</h2><p class="nota no">${esc(no)}</p>`); return; }
  abrir(`<h2>Cambiar tu reserva</h2>
    <p class="suave" style="margin:0">Ahora: ${esc(nombreC(r.cons))} · ${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</p>
    <p class="nota ok">${esc(textoCambios())}</p>
    <div class="campos2"><div><label for="c-fecha">Nuevo día</label><input type="date" id="c-fecha" min="${hoyAR()}" value="${r.fecha}"></div>
      <div><label for="c-hora">Hora de inicio</label><select id="c-hora">${horasDe(apertura(), cierre() - apertura()).map((x) => `<option value="${x}" ${x === r.horas[0] ? 'selected' : ''}>${horaTxt(x)}</option>`).join('')}</select></div></div>
    <div id="c-opciones" style="margin-top:12px"></div>`);
  const ver = async () => {
    const f = $('#c-fecha').value, ini = Number($('#c-hora').value), hs = horasDe(ini, r.horas.length).filter((x) => x < cierre());
    if (diaSemana(f) === 7) { $('#c-opciones').innerHTML = '<p class="nota alerta">Los domingos está cerrado.</p>'; return; }
    await asegurar(f, f);
    const cons = [r.cons, ...Object.keys(CATALOGO).map(Number).filter((c) => c !== r.cons)]
      .filter((c) => hs.length === r.horas.length && hs.every((x) => libre(f, x, c) || (f === r.fecha && c === r.cons && r.horas.includes(x))));
    const nuevo = P('suelta', hs, f), dif = nuevo - r.precio;
    $('#c-opciones').innerHTML = cons.length ? `<div class="lista">${cons.slice(0, 4).map((c) => `<div class="fila"><img src="${foto(c)}" alt="">
        <div class="txt"><strong>${esc(nombreC(c))}</strong>${c === r.cons ? ' <span class="pill ok">el mismo</span>' : ''}<br><span class="suave">${esc(rangos(hs))}${dif > 0 ? ` · pagás ${pesos(dif)} más` : dif < 0 ? ` · te quedan ${pesos(-dif)} a favor` : ''}</span></div>
        <div class="acc"><button class="btn btn-azul btn-chico" data-a="${c}">Cambiar acá</button></div></div>`).join('')}</div>`
      : '<p class="nota no">No hay consultorio libre a esa hora. Probá con otra.</p>';
    $$('#c-opciones [data-a]').forEach((b) => (b.onclick = () => {
      aplicarCambio(r, f, hs, Number(b.dataset.a));
      cerrar(); toast(`Listo: ${fechaLarga(f)} · ${rangos(hs)} en el ${nombreC(r.cons)}${dif > 0 ? `. Falta pagar ${pesos(dif)}.` : '.'}`);
      refrescar();
    }));
  };
  $('#c-fecha').onchange = ver; $('#c-hora').onchange = ver; ver();
}
// Repetir: misma hora y consultorio, el próximo día igual
function repetir(id) {
  const r = buscarRes(id);
  busq.fecha = proximoDia(diaSemana(r.fecha)); busq.hora = r.horas[0]; busq.dur = r.horas.length; busq.cons = r.cons;
  irA('reservar'); pintarFiltros();
  $('#repetir-aviso').innerHTML = `<p class="repetir-aviso">Repetís: <strong>${esc(DIAS[diaSemana(r.fecha)].toLowerCase())} ${esc(rangos(r.horas))} en el ${esc(nombreC(r.cons))}</strong>, el ${esc(fechaLarga(busq.fecha).toLowerCase())}. <button class="lnk" id="todos-cons">Ver otros consultorios</button></p>`;
  $('#todos-cons').onclick = () => { $('#b-cons').value = '0'; buscar(); };
  buscar();
}

// ---------------------------------------------------------------- pasarme a horario fijo
// Busca en el historial el horario que más repite (día, horas y consultorio)
function patron() {
  const m = new Map();
  for (const r of st.reservas.filter((x) => x.estado !== 'cancelada')) {
    const k = `${diaSemana(r.fecha)}|${r.horas.join(',')}|${r.cons}`;
    m.set(k, (m.get(k) || 0) + 1);
  }
  const [k, n] = [...m.entries()].sort((a, b) => b[1] - a[1])[0] || [];
  if (!k || n < 3) return null;
  const [d, hs, c] = k.split('|');
  return { dia: Number(d), horas: hs.split(',').map(Number), cons: Number(c), veces: n };
}
function cuentaFijo(dia, horas, desde) {
  const semanal = P('fijo', horas, hoyAR()), suelto = P('suelta', horas, hoyAR());
  let n = 0; for (let f = desde; f.slice(0, 7) === desde.slice(0, 7); f = sumarDias(f, 7)) n++;
  return { semanal, ahorroMes: Math.max(0, (suelto - semanal) * 4), semanas: n, primerMes: semanal * n };
}
async function pintarFijo() {
  const cont = $('#mi-fijo');
  if (st.fijo?.estado === 'pedido') {
    const f = st.fijo, c = cuentaFijo(f.dia, f.horas, f.desde);
    cont.innerHTML = `<div class="tarjeta tipo-fijo"><span class="tipo fijo">Fijo</span> <span class="pill info">Esperando que lo confirmemos</span>
        <h2 style="margin:8px 0 2px;font-size:1.3rem">Todos los ${DIAS_PL[f.dia]} · ${esc(rangos(f.horas))}</h2>
        <p class="suave" style="margin:0">${esc(nombreC(f.cons))} · ${pesos(c.semanal)} por semana · desde el ${esc(fechaLarga(f.desde).toLowerCase())}</p>
        <p class="nota ok">Recibimos tu pedido. Te avisamos por WhatsApp cuando esté confirmado. <strong>Todavía no tenés que pagar nada.</strong></p>
        <button class="btn btn-borde btn-chico" id="fijo-cancelar">Cancelar el pedido</button></div>
      <div class="ac-mail"><small>Demo: lo que harían ustedes desde el panel</small><br><button class="lnk" id="fijo-aprobar">Confirmar este horario fijo</button></div>`;
    $('#fijo-cancelar').onclick = () => { st.fijo = null; toast('Pedido cancelado.'); refrescar(); };
    $('#fijo-aprobar').onclick = () => {
      // Recién acá las reservas sueltas de ese mismo horario pasan al fijo, y lo ya pagado queda a favor
      const { sueltas, aCuenta } = sueltasDelFijo(f);
      sueltas.forEach((r) => { r.estado = 'cancelada'; }); st.saldo += aCuenta;
      f.estado = 'pendiente'; toast('Horario fijo confirmado. Falta pagar el primer mes.'); refrescar();
    };
    return;
  }
  if (st.fijo) {
    const f = st.fijo, c = cuentaFijo(f.dia, f.horas, f.desde);
    const semanas = []; for (let d = proximoDia(f.dia, hoyAR()); semanas.length < 4; d = sumarDias(d, 7)) if (d >= f.desde) semanas.push(d);
    cont.innerHTML = `<div class="tarjeta tipo-fijo"><span class="tipo fijo">Fijo</span> ${f.estado === 'pagada' ? '<span class="pill ok">Activo</span>' : f.estado === 'revision' ? '<span class="pill info">Confirmado · revisando tu comprobante</span>' : '<span class="pill alerta">Confirmado · falta pagar el primer mes</span>'}
        <h2 style="margin:8px 0 2px;font-size:1.3rem">Todos los ${DIAS_PL[f.dia]} · ${esc(rangos(f.horas))}</h2>
        <p class="suave" style="margin:0">${esc(nombreC(f.cons))} · ${pesos(c.semanal)} por semana · desde el ${esc(fechaLarga(f.desde).toLowerCase())}</p>
        <div class="numeros"><div><small>Este mes</small><b>${pesos(f.mesTotal)}</b></div><div><small>Pagado</small><b>${pesos(f.mesPagado)}</b></div>
          <div><small>Falta</small><b style="color:${f.mesTotal - f.mesPagado ? 'var(--ambar)' : 'var(--verde)'}">${pesos(f.mesTotal - f.mesPagado)}</b></div></div>
        ${f.mesTotal > f.mesPagado ? '<button class="btn btn-azul" id="pagar-mes">Pagar el mes</button>' : ''}</div>
      <h2 style="font-size:1.1rem;margin:22px 0 10px">Próximas semanas</h2>
      <div class="lista">${semanas.map((d) => `<div class="fila tipo-fijo"><div class="txt"><strong>${esc(fechaLarga(d))}</strong> · ${esc(rangos(f.horas))}
          ${f.liberadas.includes(d) ? '<br><span class="pill alerta">Hora liberada: la puede usar otra persona</span>' : ''}</div>
        <div class="acc">${f.liberadas.includes(d) ? `<button class="btn btn-borde btn-chico" data-recuperar="${d}">Recuperar la hora</button>` : `<button class="btn btn-borde btn-chico" data-liberar="${d}">Liberar hora</button>`}</div></div>`).join('')}</div>`;
    $('#pagar-mes')?.addEventListener('click', () => {
      const falta = f.mesTotal - f.mesPagado;
      abrir(`<h2>Pagar el mes</h2>${bloquePago(falta)}<button class="btn btn-azul btn-bloque" id="ok">Listo</button>`);
      $('#ok').onclick = () => { const p = cobrar(falta); f.mesPagado += falta - p.falta + (p.estado === 'revision' ? p.falta : 0); if (p.estado !== 'pendiente') f.estado = p.estado; cerrar(); toast(p.estado === 'pagada' ? 'Mes pago ✓' : 'Recibimos tu comprobante ✓'); refrescar(); };
    });
    $$('[data-liberar]').forEach((b) => (b.onclick = () => liberarHora(b.dataset.liberar)));
    $$('[data-recuperar]').forEach((b) => (b.onclick = () => recuperarHora(b.dataset.recuperar)));
    return;
  }
  const p = patron();
  let html = '';
  if (p) {
    const c = cuentaFijo(p.dia, p.horas, proximoDia(p.dia));
    html += `<div class="tarjeta sugerencia"><span class="pill ok">Te conviene</span>
      <h2 style="margin:8px 0 4px">Viniste ${p.veces} ${DIAS_PL[p.dia]} de ${esc(rangos(p.horas))} al ${esc(nombreC(p.cons))}</h2>
      <p style="margin:0">Con horario fijo es tuyo todas las semanas, nadie más lo toma, y pagás menos.</p>
      <div class="numeros"><div><small>Por semana</small><b>${pesos(c.semanal)}</b></div><div><small>Ahorrás por mes</small><b style="color:var(--verde)">${pesos(c.ahorroMes)}</b></div>
        <div><small>Se paga</small><b>del 1 al 10</b></div></div>
      <button class="btn btn-azul" id="quiero-fijo">Quiero este horario fijo</button></div>`;
  }
  html += `<div class="tarjeta" style="margin-top:14px"><h2 style="font-size:1.1rem;margin-bottom:10px">${p ? 'O elegí otro horario fijo' : 'Elegí tu horario fijo'}</h2>
    <form class="filtros" id="f-fijo">
      <div><label for="fj-dia">Día</label><select id="fj-dia">${[1, 2, 3, 4, 5, 6].map((d) => `<option value="${d}">Todos los ${DIAS_PL[d]}</option>`).join('')}</select></div>
      <div><label for="fj-hora">Hora de inicio</label><select id="fj-hora">${horasDe(apertura(), cierre() - apertura()).map((h) => `<option value="${h}" ${h === 15 ? 'selected' : ''}>${horaTxt(h)}</option>`).join('')}</select></div>
      <div><label for="fj-dur">¿Cuántas horas?</label><select id="fj-dur"><option value="1">1 hora</option><option value="2" selected>2 horas</option><option value="3">3 horas</option></select></div>
      <div><label for="fj-cons">Consultorio</label><select id="fj-cons">${Object.keys(CATALOGO).map((c) => `<option value="${c}">${esc(nombreC(Number(c)))}</option>`).join('')}</select></div>
      <button class="btn btn-borde">Ver si está libre</button></form><div id="fj-res"></div></div>`;
  cont.innerHTML = html;
  $('#quiero-fijo')?.addEventListener('click', () => confirmarFijo(p.dia, p.horas, p.cons));
  $('#f-fijo').onsubmit = async (e) => {
    e.preventDefault();
    const d = Number($('#fj-dia').value), h = Number($('#fj-hora').value), n = Number($('#fj-dur').value), c = Number($('#fj-cons').value);
    const hs = horasDe(h, n).filter((x) => x < cierre());
    if (hs.some((x) => x >= corte()) && hs.length < Number(cfg.min_horas_fijo_tarde || 2)) { $('#fj-res').innerHTML = `<p class="nota alerta">Por la tarde el fijo es de ${cfg.min_horas_fijo_tarde || 2} horas seguidas como mínimo.</p>`; return; }
    await asegurarFijo(d);
    const ok = hs.every((x) => libresFijo.get(d)?.get(x)?.has(c));
    $('#fj-res').innerHTML = ok ? `<p class="nota ok">Libre todas las semanas. <button class="lnk" id="fj-ok">Quiero este horario fijo</button></p>` : '<p class="nota no">No está libre todas las semanas. Probá con otra hora o consultorio.</p>';
    $('#fj-ok')?.addEventListener('click', () => confirmarFijo(d, hs, c));
  };
}
// Liberar la hora de una semana. Con 48 h o más: si el mes está pago, queda a favor por 30 días; si no, esa semana no se cobra.
// Con menos de 48 h la puede liberar igual, pero se paga.
const DIAS_A_FAVOR = 30;
function liberarHora(d) {
  const f = st.fijo, valor = P('fijo', f.horas, d), aTiempo = faltanHoras(d, f.horas[0]) >= HORAS_CAMBIO;
  const mesActual = [hoyAR(), f.desde].sort()[1].slice(0, 7), enElMes = d.slice(0, 7) === mesActual, pago = enElMes && f.mesPagado >= f.mesTotal;
  const vence = sumarDias(d, DIAS_A_FAVOR), n = f.horas.length, hs = n === 1 ? 'La hora' : `Las ${n} horas`;
  abrir(`<h2>¿Liberar esta hora?</h2><p style="margin:0"><span class="tipo fijo">Fijo</span> <strong>${esc(fechaLarga(d))} · ${esc(rangos(f.horas))}</strong> · ${esc(nombreC(f.cons))}</p>
    <p class="suave" style="margin:6px 0 0">${hs} de ese día ${n === 1 ? 'queda libre' : 'quedan libres'} para otra persona. Las demás semanas siguen siendo tuyas.</p>
    ${!aTiempo ? `<p class="nota no">Faltan menos de ${HORAS_CAMBIO} horas: la podés liberar, pero se paga igual.</p>`
      : pago ? `<p class="nota ok">Como ya pagaste el mes, te quedan <strong>${pesos(valor)}</strong> a favor para usar en otro horario, hasta el ${esc(fechaCorta(vence))}.</p>`
      : `<p class="nota ok">Esa semana no se te cobra: son ${pesos(valor)} menos.</p>`}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-azul" id="ok">Liberar hora</button><button class="btn btn-borde" id="no">Volver</button></div>`);
  $('#no').onclick = cerrar;
  $('#ok').onclick = () => {
    const e = { favor: aTiempo && pago ? valor : 0, menos: aTiempo && enElMes && !pago ? valor : 0 };
    f.liberadas.push(d); f.efecto[d] = e; st.saldo += e.favor; f.mesTotal -= e.menos;
    cerrar(); toast(e.favor ? `Hora liberada. Te quedan ${pesos(e.favor)} a favor.` : 'Hora liberada. ¡Gracias por avisar!'); refrescar();
  };
}
function recuperarHora(d) {
  const f = st.fijo, e = f.efecto[d] || { favor: 0, menos: 0 };
  const no = f.horas.some((h) => mia(d, h, f.cons)) ? 'Ya la reservaste de nuevo como flotante.' : st.saldo < e.favor ? 'Ya usaste el saldo que te quedó por liberarla. Podés reservarla como flotante si sigue libre.' : '';
  if (no) return abrir(`<h2>No se puede recuperar</h2><p class="nota no">${no}</p>`);
  f.liberadas = f.liberadas.filter((x) => x !== d); delete f.efecto[d]; st.saldo -= e.favor; f.mesTotal += e.menos;
  toast('Listo: la hora vuelve a ser tuya.'); refrescar();
}

function sueltasDelFijo({ dia, horas, cons, desde }) {
  const sueltas = proximas().filter((r) => diaSemana(r.fecha) === dia && r.cons === cons && r.horas.join() === horas.join() && r.fecha >= desde);
  return { sueltas, aCuenta: sueltas.filter((r) => r.estado !== 'pendiente').reduce((t, r) => t + r.precio - (r.falta || 0), 0) };
}
// El fijo es un pedido: lo confirma el equipo y recién después se paga. La reserva flotante, en cambio, es directa.
function confirmarFijo(dia, horas, cons) {
  const desde = proximoDia(dia), c = cuentaFijo(dia, horas, desde), { sueltas, aCuenta } = sueltasDelFijo({ dia, horas, cons, desde });
  abrir(`<h2>Pedir horario fijo</h2>
    <p style="margin:0"><span class="tipo fijo">Fijo</span> <strong>Todos los ${DIAS_PL[dia]} · ${esc(rangos(horas))}</strong> · ${esc(nombreC(cons))}</p>
    <p class="suave" style="margin:4px 0 0">Empieza el ${esc(fechaLarga(desde).toLowerCase())}. ${pesos(c.semanal)} por semana.</p>
    ${sueltas.length ? `<p class="nota ok">Cuando lo confirmemos, ${sueltas.length === 1 ? 'tu reserva suelta' : `tus ${sueltas.length} reservas sueltas`} en ese horario ${sueltas.length === 1 ? 'pasa' : 'pasan'} al fijo${aCuenta ? ` y lo que pagaste (${pesos(aCuenta)}) queda a favor` : ''}.</p>` : ''}
    <div class="resumen"><div class="tot" style="border:0;margin:0;padding:0"><span>Primer mes (${c.semanas} ${c.semanas === 1 ? 'semana' : 'semanas'})</span><span>${pesos(c.primerMes)}</span></div></div>
    <p class="nota alerta">Primero lo confirmamos nosotros y te avisamos. Recién ahí pagás el primer mes. Después se paga por mes, del 1 al 10.</p>
    <button class="btn btn-azul btn-bloque" id="ok">Enviar el pedido</button>`);
  $('#ok').onclick = () => {
    st.fijo = { dia, horas, cons, desde, mesTotal: c.primerMes, mesPagado: 0, liberadas: [], efecto: {}, estado: 'pedido' };
    cerrar(); toast('Recibimos tu pedido. Te avisamos cuando esté confirmado.'); refrescar();
  };
}

// ---------------------------------------------------------------- avisame si se libera
function pintarAvisos() {
  $('#mis-avisos').innerHTML = `<p class="suave" style="margin-top:0">Si alguien cancela uno de estos horarios, te llega un mail con el botón para reservarlo. Gana el primero que reserva.</p>
    <div class="lista">${st.avisos.length ? st.avisos.map((a) => `<div class="fila"><img src="${foto(a.cons)}" alt="">
      <div class="txt"><strong>${esc(fechaLarga(a.fecha))} · ${esc(rangos(horasDe(a.hora, a.dur)))}</strong><br><span class="suave">${esc(nombreC(a.cons))}</span></div>
      <div class="acc"><button class="btn btn-borde btn-chico" data-quitar="${a.id}">Quitar</button></div></div>`).join('')
    : '<p class="suave">No estás esperando ningún horario. Cuando un horario que buscás esté ocupado, tocá "Avisame si se libera".</p>'}</div>`;
  $$('[data-quitar]').forEach((b) => (b.onclick = () => { st.avisos = st.avisos.filter((a) => a.id !== Number(b.dataset.quitar)); pintarCabecera(); pintarAvisos(); }));
}
// Si alguien libera un horario que otro esperaba, en la demo lo mostramos acá
function avisarLiberado() { /* en el sistema real: se manda el mail a los que esperaban ese horario */ }
function pintarLibre() {
  const a = st.libre;
  $('#aviso-libre').innerHTML = a ? `<div class="aviso-libre"><span style="font-size:1.6rem">🔔</span><p><strong>¡Se liberó un horario que esperabas!</strong><br>
      ${esc(fechaLarga(a.fecha))} · ${esc(rangos(horasDe(a.hora, a.dur)))} en el ${esc(nombreC(a.cons))}. Te mandamos el mail; gana el primero que reserva.</p>
      <button class="btn btn-azul" id="reservar-libre">Reservar ahora</button></div>` : '';
  $('#reservar-libre')?.addEventListener('click', () => confirmarReserva(a.fecha, horasDe(a.hora, a.dur).filter((h) => h < cierre()), a.cons, () => {
    st.avisos = st.avisos.filter((x) => x.id !== a.id); st.libre = null;
  }));
}
$('#simular-libre').onclick = () => {
  if (!st.avisos.length) st.avisos.push({ id: ++st.ultimoId, fecha: proximoDia(5), hora: 18, dur: 1, cons: 3 });
  st.libre = st.avisos[0];
  pintarCabecera(); window.scrollTo({ top: 0, behavior: 'smooth' });
};

// ---------------------------------------------------------------- asistente: mover o reservar escribiendo
const asistente = crearAsistenteEspacio({
  $, esc, horaTxt, rangos, fechaLarga, pesos, hoyAR, nombreC, proximas, agenda, pillTipo, corte,
  nombre: () => yo.nombre.split(' ')[0], nombreDia: (f) => DIAS[diaSemana(f)].toLowerCase(),
  // hasta fin del mes que viene, como en la web
  fechaMax: () => { const [a, m] = hoyAR().split('-').map(Number); return new Date(Date.UTC(a, m + 1, 0)).toISOString().slice(0, 10); },
  puedeMover: noSePuedeMover, quedan: textoCambios,
  condicion: textoCambios,
  async buscarLibres({ fecha, dur, hora, franja, res }) {
    await asegurar(fecha, fecha);
    const [ini, fin] = hora ? [hora, hora + 1] : franja === 'manana' ? [apertura(), corte()] : franja === 'tarde' ? [corte(), cierre()] : franja === 'noche' ? [18, cierre()] : [apertura(), cierre()];
    const cons = Object.keys(CATALOGO).map(Number).filter((c) => c !== 6 || res?.cons === 6);   // el Salón es para grupos
    if (res) cons.sort((a, b) => (b === res.cons) - (a === res.cons));
    const ops = [];
    for (let h = ini; h < fin && h + dur <= cierre(); h++) {
      const hs = horasDe(h, dur);
      if (faltanHoras(fecha, h) <= 0 || (!hora && franja && h + dur > fin)) continue;
      if (res && res.fecha === fecha && res.horas[0] === h) continue;
      const c = cons.find((x) => hs.every((y) => libre(fecha, y, x) || (res && fecha === res.fecha && x === res.cons && res.horas.includes(y))));
      if (c) ops.push({ horas: hs, cons: c, dif: res ? P('suelta', hs, fecha) - res.precio : 0 });
    }
    // hasta 4 opciones repartidas en la franja
    if (ops.length <= 4) return ops;
    return [0, 1, 2, 3].map((i) => ops[Math.round((i * (ops.length - 1)) / 3)]);
  },
  mover: (r, f, hs, c) => { aplicarCambio(r, f, hs, c); pintarCabecera(); },
  reservar: (f, hs, c, listo) => confirmarReserva(f, hs, c, listo),
});

// ---------------------------------------------------------------- entrada
const acceso = crearAcceso({ $, esc, alEntrar: (quien) => {
  if (quien.cel !== yo.cel) { Object.assign(yo, { porUnir: null }, quien); datosIniciales(); asistente.reiniciar(); }   // otra persona: nunca ve lo del anterior
  $('#v-entrar').classList.add('oculto'); $('#v-app').classList.remove('oculto'); refrescar(); buscar(); } });
$('#salir').onclick = () => { $('#v-app').classList.add('oculto'); $('#v-entrar').classList.remove('oculto'); acceso.mostrar(); };

const [c, p] = await Promise.all([sb.from('config').select('clave, valor'), sb.from('precios').select('modalidad, franja, valor, vigente_desde')]);
Object.assign(cfg, Object.fromEntries((c.data || []).map((r) => [r.clave, r.valor])));
precios = p.data || [];
busq.fecha = (() => { let f = sumarDias(hoyAR(), 1); if (diaSemana(f) === 7) f = sumarDias(f, 1); return f; })();
pintarFiltros();
