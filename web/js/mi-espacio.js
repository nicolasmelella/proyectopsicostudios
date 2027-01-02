// "Mi espacio" del profesional (DEMO): reservar logueado, mis reservas con cambiar/cancelar
// (hasta 48 h antes, sin saldo a favor), repetir desde el historial, pasarse a horario fijo y
// "avisame si se libera". Los datos del profesional son de prueba y viven solo en esta página;
// la disponibilidad y los precios salen del simulador de siempre.
import { crearCliente, esc, pesos, hoyAR, horaAR, sumarDias, diaSemana, fechaLarga, fechaCorta, horaTxt, rangos, precioHora, DIAS } from './comun.js';
import { crearAcceso } from './acceso.js';
import { crearCharlaWhatsapp } from './mi-asistente.js';
import { CATALOGO, personas } from './catalogo.js';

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
// Lo de las otras cuentas: cada una guarda lo suyo y sus horarios figuran ocupados para el resto
const otros = new Map();
function cambiarA(quien) {
  if (yo.cel) otros.set(yo.cel, { ...st });
  Object.assign(yo, { porUnir: null }, quien);
  const guardado = otros.get(yo.cel); otros.delete(yo.cel);
  if (guardado) Object.assign(st, guardado, { tab: 'reservar' }); else datosIniciales();
}
// Quien recién crea su cuenta arranca sin nada. Laura además tiene un horario fijo, para ver los dos tipos juntos.
function datosIniciales() {
  Object.assign(st, { reservas: [], fijo: null, avisos: [], ultimoId: 100, tab: 'reservar', libre: null, cambios: [] });
  if (yo.nueva) return;
  const hoy = hoyAR();
  if (yo.nombre === 'Lucía Fernández') {   // solo flotantes, casi siempre el mismo día: le conviene pasarse a fijo
    for (let i = 1; i <= 5; i++) agregar({ fecha: sumarDias(proximoDia(6), -7 * i), horas: [18, 19], cons: 2, estado: 'pagada' });
    agregar({ fecha: proximoDia(6), horas: [18, 19], cons: 2, estado: 'pagada' });
    return;
  }
  if (yo.nombre === 'Laura Gómez') {
    const mes = cuentaFijo(2, [10, 11], proximoDia(2, `${hoy.slice(0, 8)}01`)).primerMes;
    st.fijo = { dia: 2, horas: [10, 11], cons: 5, desde: proximoDia(2, sumarDias(hoy, -56)), mesTotal: mes, mesPagado: mes, liberadas: [], efecto: {}, movidas: {}, estado: 'pagada' };
  }
  // historial: varios jueves de 17 a 19 en el Consultorio 3 y algunas sueltas
  let j = hoy; while (diaSemana(j) !== 4) j = sumarDias(j, -1); if (j === hoy) j = sumarDias(j, -7);
  for (let i = 0; i < 6; i++) agregar({ fecha: sumarDias(j, -7 * i), horas: [17, 18], cons: 3, estado: 'pagada' });
  agregar({ fecha: sumarDias(j, -9), horas: [10], cons: 1, estado: 'pagada' });
  agregar({ fecha: sumarDias(j, -19), horas: [9, 10], cons: 5, estado: 'pagada' });
  // próximas: el jueves que viene (paga) y una en dos días (la cargó el equipo sin pagar: solo el equipo puede hacer eso)
  agregar({ fecha: proximoDia(4), horas: [17, 18], cons: 3, estado: 'pagada' });
  let d2 = sumarDias(hoy, 2); if (diaSemana(d2) === 7) d2 = sumarDias(d2, 1);
  agregar({ fecha: d2, horas: [15], cons: 2, estado: 'sinpagar' });
  // una paga para mañana: ya no se puede cambiar (menos de 48 h)
  let d1 = sumarDias(hoy, 1); if (diaSemana(d1) === 7) d1 = sumarDias(d1, 1);
  agregar({ fecha: d1, horas: [8], cons: 4, estado: 'pagada' });
  // y una paga, de 9 a 10, para probar el cambio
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
  for (let d = proximoDia(f.dia, hoyAR()); l.length < n; d = sumarDias(d, 7)) if (d >= f.desde) l.push({ tipo: 'fijo', fecha: d, horas: f.horas, cons: f.cons, precio: P('fijo', f.horas, d), estado: f.estado, liberada: f.liberadas.includes(d) });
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
// Libre para mí: lo dice el simulador, y no lo tengo yo ni otra cuenta
const usa = (s, f, h, c) => s.reservas.some((r) => r.estado !== 'cancelada' && !(r.estado === 'guardada' && Date.now() >= r.vence) && r.fecha === f && r.cons === c && r.horas.includes(h))
  || (s.fijo && s.fijo.dia === diaSemana(f) && f >= s.fijo.desde && s.fijo.cons === c && s.fijo.horas.includes(h) && !s.fijo.liberadas.includes(f));
const mia = (f, h, c) => usa(st, f, h, c), deOtro = (f, h, c) => [...otros.values()].some((s) => usa(s, f, h, c));
const liberados = new Set();   // los que la demo simula que alguien canceló
const libre = (f, h, c) => (!!libres.get(f)?.get(h)?.has(c) || liberados.has(`${f}|${h}|${c}`)) && !mia(f, h, c) && !deOtro(f, h, c);
// Al mover una reserva, las horas que ya son suyas también sirven
const sirve = (r, f, hs, c) => hs.every((x) => libre(f, x, c) || (r && f === r.fecha && c === r.cons && r.horas.includes(x) && !deOtro(f, x, c)));
// Regla: el profesional paga en el momento, con media hora de tolerancia; después el horario se libera solo. De a uno por vez,
// para que nadie junte horas sin pagar. Sin pagar y sin vencimiento solo puede quedar lo que carga el equipo desde el panel.
const MINUTOS_PAGO = 30;
const REGLA = 'No se devuelve la plata. Si no podés venir, reemplazás la hora por otro horario: hasta 48 horas antes y dos veces por mes.';
const horaVence = (r) => new Date(r.vence).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' });
function vencer() {
  let mias = 0;
  for (const s of [st, ...otros.values()]) for (const r of s.reservas || []) if (r.estado === 'guardada' && Date.now() >= r.vence) { r.estado = 'cancelada'; if (s === st) mias++; }
  return mias;
}
setInterval(() => { if (vencer() && yo.cel) { cerrar(); toast('Pasó la media hora sin pagar: el horario quedó libre.'); refrescar(); if (st.tab === 'reservar') buscar(); } }, 5000);
// Antes de guardar se vuelve a preguntar: pudo tomarlo otra persona mientras tanto
async function sigueLibre(r, f, hs, c) { vencer(); cargado.delete(f); await asegurar(f, f); return sirve(r, f, hs, c); }
const loTomaron = () => { abrir('<h2>Ese horario se acaba de ocupar</h2><p class="nota no">Otra persona lo reservó recién. No se guardó nada. Elegí otro horario.</p>'); buscar(); };
// El fijo tiene que estar libre todas las semanas. Lo suyo no cuenta: esas reservas pasan al fijo.
async function fijoLibre(d, hs, c) {
  libresFijo.delete(d); await asegurarFijo(d);
  const desde = proximoDia(d), choca = (s, h) => s.reservas.some((r) => r.estado !== 'cancelada' && r.fecha >= desde && diaSemana(r.fecha) === d && r.cons === c && r.horas.includes(h))
    || (s.fijo && s.fijo.dia === d && s.fijo.cons === c && s.fijo.horas.includes(h));
  return hs.every((h) => libresFijo.get(d)?.get(h)?.has(c) && ![...otros.values()].some((s) => choca(s, h)));
}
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
    const hechas = st.reservas, fijo = st.fijo, avisos = st.avisos, tab = st.tab, antes = yo.cel;   // lo que hizo mientras esperaba no se pierde
    cambiarA(acceso.unir(yo.porUnir)); otros.delete(antes); st.tab = tab;
    hechas.forEach((r) => agregar({ ...r, id: ++st.ultimoId })); st.fijo ||= fijo; st.avisos.push(...avisos.map((a) => ({ ...a, id: ++st.ultimoId })));
    toast('Listo: ya ve sus reservas anteriores.'); refrescar(); buscar();
  });
  const prox = agenda().filter((r) => !r.liberada), p = prox[0];
  const no = p && noSePuedeMover(p), otra = no && prox.some((r) => !noSePuedeMover(r));   // si esta ya no se puede, ofrece mover otra
  // Todo lo que se puede hacer con la próxima, sin tener que entrar a otra pantalla
  const acciones = p ? [
    ['guardada', 'sinpagar'].includes(p.estado) && !p.tipo ? '<button class="btn btn-azul btn-chico" id="px-pagar">Pagar</button>' : '',
    !no ? '<button class="btn btn-azul btn-chico" id="px-mover">Mover hora</button>' : otra ? '<button class="btn btn-azul btn-chico" data-ir="reservas">Mover otra hora</button>' : '',
    p.tipo === 'fijo' ? '<button class="btn btn-borde btn-chico" id="px-liberar">Liberar hora</button>' : '',
    '<button class="btn btn-borde btn-chico" data-ir="reservas">Ver mis reservas</button>'].join('') : '';
  $('#proxima').innerHTML = p ? `<div class="tarjeta proxima tipo-${p.tipo || 'flotante'}"><img src="${foto(p.cons)}" alt="">
      <div class="txt">${pillTipo(p)} <small class="suave">Tu próxima reserva</small><div style="font:700 1.05rem var(--f-tit)">${esc(fechaLarga(p.fecha))} · ${esc(rangos(p.horas))}</div>
        <div class="suave">${esc(nombreC(p.cons))} · ${p.tipo && p.estado === 'pendiente' ? '<span class="pill alerta">Falta pagar el mes</span>' : pillEstado(p)}</div></div>
      <div class="px-acc">${acciones}</div>${no && p.estado !== 'guardada' ? `<p class="suave px-no">${esc(no)}</p>` : ''}</div>`
    : `<p class="suave" style="margin:4px 0 14px">${yo.nueva ? 'Tu cuenta ya está lista. ' : ''}Podés alquilar de dos maneras:</p><div class="modos">
      <div class="tarjeta tipo-flotante"><span class="tipo flotante">Flotante</span><p>Reservás un día y una hora cuando lo necesitás. Se paga cada reserva.</p><button class="btn btn-rosa btn-chico" data-ir="reservar">Reservar una hora</button></div>
      <div class="tarjeta tipo-fijo"><span class="tipo fijo">Fijo</span><p>El mismo día y hora todas las semanas, guardado para vos. Se paga por mes.</p><button class="btn btn-azul btn-chico" data-ir="fijo">Elegir mi horario fijo</button></div></div>`;
  $$('#proxima [data-ir]').forEach((b) => (b.onclick = () => { irA(b.dataset.ir); $('.tabs').scrollIntoView({ behavior: 'smooth' }); }));
  $('#px-pagar')?.addEventListener('click', () => pagarReserva(p.id));
  $('#px-mover')?.addEventListener('click', () => elegirReemplazo(p));
  $('#px-liberar')?.addEventListener('click', () => liberarHora(p.fecha));
  $('#n-avisos').textContent = st.avisos.length; $('#n-avisos').classList.toggle('oculto', !st.avisos.length);
  pintarLibre();
}
const pillEstado = (r) => (r.estado === 'guardada' ? `<span class="pill alerta">Guardada hasta las ${horaVence(r)} · falta pagar</span>`
  : r.estado === 'enmes' ? '<span class="pill info">Se paga con el mes del fijo</span>'
  : r.estado === 'sinpagar' ? `<span class="pill alerta">Cargada por el equipo · falta pagar ${pesos(r.precio)}</span>`
  : r.estado === 'revision' ? '<span class="pill info">Comprobante en revisión</span>' : '<span class="pill ok">Pagada</span>');
function irA(tab) {
  st.tab = tab;
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
  $$('[data-vista]').forEach((s) => s.classList.toggle('oculto', s.dataset.vista !== tab));
  ({ reservar: () => {}, reservas: pintarReservas, fijo: pintarFijo, avisos: pintarAvisos })[tab]();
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

// Pago: siempre en el momento y por transferencia; sin la captura no se confirma.
const ALIAS = 'psicostudios.demo';
function bloquePago(total) {
  return `<div class="resumen">
      <div class="tot"><span>A transferir</span><span>${pesos(total)}</span></div></div>
    <div class="pasos"><div><b>1</b><span>Transferí <strong>${pesos(total)}</strong> al alias <strong>${ALIAS}</strong> <button type="button" class="lnk" id="p-copiar">Copiar</button></span></div>
        <div><b>2</b><span>Subí la captura<input type="file" id="p-captura" accept="image/*,application/pdf" aria-label="Captura de la transferencia">
          <small class="suave">Demo: sirve cualquier foto, no se manda a ningún lado. <button type="button" class="lnk" id="p-prueba">Usar una de prueba</button></small></span></div></div>`;
}
// Habilita el botón recién con la captura
function conectarPago(hacer) {
  const ok = $('#ok'), captura = $('#p-captura');
  const listo = (t) => { ok.disabled = false; if (t) $('#p-prueba').parentElement.innerHTML = `<span class="pill ok">${esc(t)} ✓</span>`; };
  ok.disabled = true;
  captura.onchange = () => { if (captura.files.length) listo('Captura lista'); };
  $('#p-prueba').onclick = () => listo('Captura de prueba lista');
  $('#p-copiar').onclick = async () => { try { await navigator.clipboard.writeText(ALIAS); toast('Alias copiado'); } catch { toast(ALIAS); } };
  ok.onclick = async () => { ok.disabled = true; await hacer(); };
}
async function confirmarReserva(f, hs, c, despues) {
  vencer();
  const sinPagar = st.reservas.find((r) => r.estado === 'guardada');
  if (sinPagar) {
    abrir(`<h2>Primero pagá el que tenés guardado</h2><p style="margin:0">${esc(nombreC(sinPagar.cons))} · ${esc(fechaLarga(sinPagar.fecha))} · ${esc(rangos(sinPagar.horas))}</p>
      <p class="nota alerta">Te lo guardamos hasta las ${horaVence(sinPagar)}. Se guarda un horario sin pagar por vez.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-azul" id="g-pagar">Pagarlo</button><button class="btn btn-borde" id="g-soltar">Dejarlo libre</button></div>`);
    $('#g-pagar').onclick = () => pagarReserva(sinPagar.id);
    $('#g-soltar').onclick = () => soltar(sinPagar.id);
    return;
  }
  if (!(await sigueLibre(null, f, hs, c))) return loTomaron();
  // Repaso antes de guardar nada: día, hora, consultorio y precio. Recién con el "sí" se guarda y empieza a correr la media hora.
  const misma = agenda().filter((r) => !r.liberada && r.fecha === f), cruza = misma.find((r) => r.horas.some((h) => hs.includes(h)));
  abrir(`<h2>¿Confirmás esta reserva?</h2>
    <div class="repaso"><img src="${foto(c)}" alt=""><div>${pillTipo({})}<strong class="rp-dia">${esc(fechaLarga(f))}${cercaDe(f)}</strong><strong>${esc(rangos(hs))}</strong><span>${esc(nombreC(c))} · ${hs.length} ${hs.length === 1 ? 'hora' : 'horas'}</span></div></div>
    <div class="resumen"><div class="tot" style="border:0;margin:0;padding:0"><span>Total</span><span>${pesos(P('suelta', hs, f))}</span></div></div>
    ${cruza ? `<p class="nota alerta"><strong>Ojo: ya tenés una reserva a esa hora,</strong> en el ${esc(nombreC(cruza.cons))}, de ${esc(rangos(cruza.horas))}.</p>` : misma.length ? `<p class="nota alerta">Ese día ya tenés otra reserva: ${esc(misma.map((r) => `${rangos(r.horas)} en el ${nombreC(r.cons)}`).join(' y '))}.</p>` : ''}
    <p class="suave" style="font-size:.95rem">${faltanHoras(f, hs[0]) < HORAS_CAMBIO ? `Falta menos de ${HORAS_CAMBIO} horas: después de reservarla no la vas a poder cambiar, y el dinero no se devuelve.` : REGLA}</p>
    <button class="btn btn-azul btn-bloque" id="conf-si">Sí, reservar y pagar</button>
    <button class="btn btn-borde btn-bloque" id="conf-no" style="margin-top:8px">No, elegir otro horario</button>`);
  $('#conf-no').onclick = cerrar;
  $('#conf-si').onclick = async () => { $('#conf-si').disabled = true; if (await sigueLibre(null, f, hs, c)) guardarReserva(f, hs, c, despues); else loTomaron(); };
}
const cercaDe = (f) => (f === hoyAR() ? ' <em>(hoy)</em>' : f === sumarDias(hoyAR(), 1) ? ' <em>(mañana)</em>' : '');
function guardarReserva(f, hs, c, despues) {
  const r = agregar({ fecha: f, horas: hs, cons: c, estado: 'guardada', vence: Date.now() + MINUTOS_PAGO * 60000, despues });
  refrescar(); if (st.tab === 'reservar') buscar();
  pagarReserva(r.id);
}
function soltar(id) { buscarRes(id).estado = 'cancelada'; cerrar(); toast('El horario quedó libre.'); refrescar(); if (st.tab === 'reservar') buscar(); }
function pagarReserva(id) {
  const r = buscarRes(id), guardada = r.estado === 'guardada';
  abrir(`<h2>${guardada ? 'Pagá para confirmar' : 'Pagar tu reserva'}</h2>
    <p style="margin:0">${pillTipo({})} <strong>${esc(nombreC(r.cons))}</strong> · ${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</p>
    ${guardada ? `<p class="nota alerta"><strong>Te guardamos el horario hasta las ${horaVence(r)}.</strong> Si no lo pagás en esos ${MINUTOS_PAGO} minutos, queda libre para otra persona.</p>` : ''}
    ${bloquePago(r.precio)}
    <p class="suave" style="font-size:.95rem">${REGLA}</p>
    <button class="btn btn-azul btn-bloque" id="ok">Confirmar reserva</button>
    ${guardada ? '<p style="text-align:center;margin:12px 0 0"><button type="button" class="lnk" id="g-soltar">No la quiero, dejarla libre</button></p>' : ''}
    <p style="text-align:center;margin:12px 0 0"><button type="button" class="lnk" id="p-ayuda">Tengo un problema con el pago</button></p>`);
  $('#p-ayuda').onclick = () => pedirAyuda('Tengo un problema para pagar una reserva', r);
  $('#g-soltar')?.addEventListener('click', () => soltar(id));
  conectarPago(() => {
    vencer();
    if (r.estado === 'cancelada') { abrir('<h2>Se venció el tiempo para pagar</h2><p class="nota no">Pasó la media hora y el horario quedó libre. Si ya transferiste, escribinos y lo resolvemos.</p>'); return refrescar(); }
    r.estado = 'revision'; delete r.vence;
    const { despues } = r; delete r.despues;
    cerrar(); despues?.();
    toast('Reservado. Revisamos tu comprobante y te confirmamos ✓');
    refrescar(); if (st.tab === 'reservar') buscar();
  });
}

// ---------------------------------------------------------------- mis reservas
function pintarReservas() {
  const prox = agenda().filter((r) => !r.liberada || !st.fijo.movidas[r.fecha]), pas = pasadas();
  const fila = (r, acciones) => `<div class="fila tipo-${r.tipo || 'flotante'}"><img src="${foto(r.cons)}" alt="">
    <div class="txt">${pillTipo(r)} <strong>${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</strong><br><span class="suave">${esc(nombreC(r.cons))}${r.tipo || r.mod ? '' : ` · ${pesos(r.precio)}`}</span> ${r.liberada ? '<span class="pill alerta">Hora liberada</span>' : r.tipo ? (r.estado === 'pagada' ? '<span class="pill ok">Mes pago</span>' : r.estado === 'revision' ? '<span class="pill info">Comprobante en revisión</span>' : '<span class="pill alerta">Falta pagar el mes</span>') : acciones ? pillEstado(r) : ''}</div>
    <div class="acc">${acciones || ''}</div></div>`;
  const porMes = new Map();
  for (const r of pas) { const m = r.fecha.slice(0, 7); if (!porMes.has(m)) porMes.set(m, []); porMes.get(m).push(r); }
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  $('#mis-reservas').innerHTML = `<h2 style="font-size:1.15rem;margin-bottom:2px">Próximas</h2><p class="suave" style="margin:0 0 10px">Podés mover una hora hasta ${HORAS_CAMBIO} horas antes. ${esc(textoCambios())}</p>
    <p class="leyenda"><span><span class="tipo fijo">Fijo</span> tu lugar todas las semanas</span><span><span class="tipo flotante">Flotante</span> una reserva suelta</span></p>
    <div class="lista">${prox.length ? prox.map((r) => fila(r, r.tipo ? '<button class="btn btn-borde btn-chico" data-ver-fijo>Ver mi fijo</button>' : `${['guardada', 'sinpagar'].includes(r.estado) ? `<button class="btn btn-azul btn-chico" data-pagar="${r.id}">Pagar</button>` : ''}${r.estado === 'guardada' ? `<button class="btn btn-borde btn-chico" data-soltar="${r.id}">Dejarla libre</button>` : `<button class="btn btn-borde btn-chico" data-cambiar="${r.id}">Mover</button>${r.mod ? '' : `<button class="btn btn-peligro btn-chico" data-cancelar="${r.id}">Cancelar</button>`}`}`)).join('')
      : '<p class="suave">No tenés reservas próximas.</p>'}</div>
    ${pas.length ? '<h2 style="font-size:1.15rem;margin:26px 0 0">Historial</h2>' : ''}
    ${[...porMes.entries()].map(([m, rs]) => `<div class="mes">${MES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)} · ${rs.reduce((t, r) => t + r.horas.length, 0)} horas</div>
      <div class="lista">${rs.map((r) => fila(r, `<button class="btn btn-rosa btn-chico" data-repetir="${r.id}">Repetir</button>`).replace(/<span class="pill[^>]*>[^<]*<\/span>/, '')).join('')}</div>`).join('')}`;
  $$('[data-ver-fijo]').forEach((b) => (b.onclick = () => irA('fijo')));
  $$('[data-pagar]').forEach((b) => (b.onclick = () => pagarReserva(Number(b.dataset.pagar))));
  $$('[data-soltar]').forEach((b) => (b.onclick = () => soltar(Number(b.dataset.soltar))));
  $$('[data-cambiar]').forEach((b) => (b.onclick = () => cambiarReserva(Number(b.dataset.cambiar))));
  $$('[data-cancelar]').forEach((b) => (b.onclick = () => cancelarReserva(Number(b.dataset.cancelar))));
  $$('[data-repetir]').forEach((b) => (b.onclick = () => repetir(Number(b.dataset.repetir))));
}
const buscarRes = (id) => st.reservas.find((r) => r.id === id);
function cancelarReserva(id) {
  const r = buscarRes(id), pagada = r.estado !== 'sinpagar', mover = pagada && !noSePuedeMover(r);
  // No hay saldo a favor: lo pagado no se devuelve. Si todavía se puede, lo que conviene es cambiarla.
  abrir(`<h2>¿Cancelar esta reserva?</h2><p style="margin:0">${esc(nombreC(r.cons))} · ${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</p>
    ${pagada ? `<p class="nota no">Si la cancelás, los <strong>${pesos(r.precio)}</strong> que pagaste no se devuelven.</p>` : '<p class="nota alerta">La cargó el equipo y todavía no está paga. Escribinos para cancelarla.</p>'}
    ${mover ? `<p class="nota ok"><strong>Reemplazala por otro horario</strong> y no la perdés. ${esc(textoCambios())}</p>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap">${mover ? '<button class="btn btn-azul" id="mejor-cambiar">Elegir otro horario</button>' : ''}
      ${pagada ? '<button class="btn btn-peligro" id="ok">Cancelar igual</button>' : ''}<button class="btn btn-borde" id="no">Volver</button></div>`);
  $('#no').onclick = cerrar;
  $('#mejor-cambiar')?.addEventListener('click', () => cambiarReserva(id));
  $('#ok')?.addEventListener('click', () => { r.estado = 'cancelada'; cerrar(); toast('Reserva cancelada. El horario quedó libre.'); avisarLiberado(r); refrescar(); });
}
// Regla: se cambia hasta 48 h antes y hasta dos veces por mes por profesional. Después, la hora se paga igual. Cuenta el mes en que se hace el cambio, no el del turno.
const CAMBIOS_POR_MES = 2, HORAS_CAMBIO = 48;
const cambiosQuedan = () => Math.max(0, CAMBIOS_POR_MES - st.cambios.filter((f) => f.slice(0, 7) === hoyAR().slice(0, 7)).length);
const textoCambios = () => { const n = cambiosQuedan(); return n ? `Te ${n === 1 ? 'queda 1 cambio' : `quedan ${n} cambios`} este mes.` : 'Ya usaste tus 2 cambios de este mes.'; };
const noSePuedeMover = (r) => (r.estado === 'guardada' ? 'Primero tenés que pagar esa reserva.' : faltanHoras(r.fecha, r.horas[0]) <= 0 ? 'Esa reserva ya empezó: no se puede mover.'
  : faltanHoras(r.fecha, r.horas[0]) < HORAS_CAMBIO ? `Faltan menos de ${HORAS_CAMBIO} horas para esa reserva: ya no se puede cambiar y la hora se paga igual.`
  : !cambiosQuedan() ? 'Ya usaste tus 2 cambios de este mes. El mes que viene vas a tener otros 2.' : '');
// Deja la reserva en el día, horas y consultorio nuevos. Si sale más, la diferencia se paga en el momento; si sale menos, no se devuelve.
function aplicarCambio(r, f, hs, c, estado) {
  const viejo = { ...r }, nuevo = P(modalidad(r), hs, f);
  st.cambios.push(hoyAR());
  if (r.tipo === 'fijo') {   // esa semana del fijo queda libre y la hora pasa al horario nuevo; el resto del fijo no cambia
    const x = st.fijo, pago = r.fecha.slice(0, 7) === mesDelFijo() && x.mesPagado >= x.mesTotal;
    x.liberadas.push(r.fecha); x.movidas[r.fecha] = `${fechaLarga(f)} · ${rangos(hs)}`;
    agregar({ fecha: f, horas: hs, cons: c, precio: nuevo, mod: 'fijo', estado: estado || (pago ? x.estado : 'enmes') });
    return avisarLiberado(viejo);
  }
  Object.assign(r, { fecha: f, horas: hs, cons: c, precio: nuevo });
  if (estado === 'revision') r.estado = estado;
  avisarLiberado(viejo);
}
const modalidad = (r) => (r.tipo === 'fijo' || r.mod === 'fijo' ? 'fijo' : 'suelta');
async function hacerCambio(r, f, hs, c, listo) {
  const dif = r.estado === 'sinpagar' ? 0 : P(modalidad(r), hs, f) - r.precio;   // sin pagar: solo cambia lo que debe
  const guardar = async () => {
    const no = noSePuedeMover(r);
    if (no) return abrir(`<h2>No se puede mover</h2><p class="nota no">${esc(no)}</p>`);
    if (!(await sigueLibre(r, f, hs, c))) return loTomaron();
    aplicarCambio(r, f, hs, c, dif > 0 ? 'revision' : null); cerrar(); listo();
  };
  const antesAhora = `<div class="cambio"><div><small>Antes</small>${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}<br>${esc(nombreC(r.cons))}</div><div class="nuevo"><small>Ahora</small><strong>${esc(fechaLarga(f))} · ${esc(rangos(hs))}</strong><br>${esc(nombreC(c))}</div></div>`;
  if (dif <= 0) {
    const n = cambiosQuedan() - 1;
    abrir(`<h2>¿Confirmás el cambio?</h2>${antesAhora}
      <p class="nota ok">${dif < 0 ? 'El horario nuevo cuesta menos: la diferencia no se devuelve.' : r.estado === 'sinpagar' ? `Queda para pagar ${pesos(P(modalidad(r), hs, f))}.` : 'No pagás nada más.'} ${n ? 'Después te queda 1 cambio este mes.' : 'Es tu último cambio de este mes.'}</p>
      <button class="btn btn-azul btn-bloque" id="conf-si">Sí, mover la hora</button>
      <button class="btn btn-borde btn-bloque" id="conf-no" style="margin-top:8px">No, dejarla como estaba</button>`);
    $('#conf-no').onclick = cerrar;
    $('#conf-si').onclick = () => { $('#conf-si').disabled = true; guardar(); };
    return;
  }
  abrir(`<h2>Pagá la diferencia</h2>${antesAhora}
    <p class="suave" style="margin:4px 0 0">El horario nuevo cuesta más. Hasta que no pagues, tu reserva queda como estaba.</p>${bloquePago(dif)}
    <button class="btn btn-azul btn-bloque" id="ok">Confirmar el cambio</button>`);
  conectarPago(guardar);
}
// Cambiar: otro día u hora (misma duración)
const cambiarReserva = (id) => elegirReemplazo(buscarRes(id));
// Hasta 2 horarios para elegir: el que pidió o los más cercanos de ese día, en su mismo consultorio si se puede
const OPCIONES = 2;
function opcionesCerca(r, f, ini) {
  const n = r.horas.length, cons = Object.keys(CATALOGO).map(Number).filter((c) => c !== 6 || r.cons === 6).sort((a, b) => (b === r.cons) - (a === r.cons));
  return horasDe(apertura(), cierre() - apertura() - n + 1).filter((h) => faltanHoras(f, h) > 0 && !(f === r.fecha && h === r.horas[0]))
    .sort((a, b) => Math.abs(a - ini) - Math.abs(b - ini) || a - b)
    .map((h) => ({ horas: horasDe(h, n), cons: cons.find((c) => sirve(r, f, horasDe(h, n), c)) })).filter((o) => o.cons).slice(0, OPCIONES);
}
function elegirReemplazo(r) {
  const no = noSePuedeMover(r);
  if (no) { abrir(`<h2>No se puede mover</h2><p class="nota no">${esc(no)}</p>`); return; }
  abrir(`<h2>Mover tu hora</h2>
    <p style="margin:0">${pillTipo(r)} ${esc(nombreC(r.cons))} · ${esc(fechaLarga(r.fecha))} · ${esc(rangos(r.horas))}</p>
    <p class="nota ok">${esc(textoCambios())}${r.tipo === 'fijo' ? ' Se mueve solo esa semana: tu horario fijo sigue igual.' : ''}</p>
    <div class="campos2"><div><label for="c-fecha">¿Qué día te sirve?</label><input type="date" id="c-fecha" min="${hoyAR()}" value="${r.fecha}"></div>
      <div><label for="c-hora">¿Cerca de qué hora?</label><select id="c-hora">${horasDe(apertura(), cierre() - apertura()).map((x) => `<option value="${x}" ${x === r.horas[0] ? 'selected' : ''}>${horaTxt(x)}</option>`).join('')}</select></div></div>
    <div id="c-opciones" style="margin-top:12px"></div>`);
  const ver = async () => {
    const f = $('#c-fecha').value;
    if (!f) return;
    if (diaSemana(f) === 7) { $('#c-opciones').innerHTML = '<p class="nota alerta">Los domingos está cerrado.</p>'; return; }
    await asegurar(f, f);
    const ops = opcionesCerca(r, f, Number($('#c-hora').value));
    $('#c-opciones').innerHTML = ops.length ? `<div class="lista">${ops.map((o, i) => { const dif = r.estado === 'sinpagar' ? 0 : P(modalidad(r), o.horas, f) - r.precio; return `<div class="fila"><img src="${foto(o.cons)}" alt="">
        <div class="txt"><strong>${esc(rangos(o.horas))}</strong><br><span class="suave">${esc(nombreC(o.cons))}${dif > 0 ? ` · pagás ${pesos(dif)} más` : ''}</span></div>
        <div class="acc"><button class="btn btn-azul btn-chico" data-a="${i}">Elegir</button></div></div>`; }).join('')}</div>`
      : '<p class="nota no">Ese día no hay lugar. Probá con otro.</p>';
    $$('#c-opciones [data-a]').forEach((b) => (b.onclick = () => { const o = ops[Number(b.dataset.a)];
      hacerCambio(r, f, o.horas, o.cons, () => { toast(`Listo: ${fechaLarga(f)} · ${rangos(o.horas)} en el ${nombreC(o.cons)}.`); refrescar(); }); }));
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
      // Recién acá las reservas sueltas de ese mismo horario pasan al fijo, y lo ya pagado cuenta para el primer mes
      const { sueltas, aCuenta } = sueltasDelFijo(f);
      sueltas.forEach((r) => { r.estado = 'cancelada'; }); f.mesPagado = Math.min(aCuenta, f.mesTotal);
      f.estado = f.mesPagado < f.mesTotal ? 'pendiente' : 'pagada'; toast(`Horario fijo confirmado.${f.estado === 'pendiente' ? ' Falta pagar el primer mes.' : ''}`); refrescar();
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
          ${f.movidas[d] ? `<br><span class="pill info">Movida al ${esc(f.movidas[d].toLowerCase())}</span>` : f.liberadas.includes(d) ? '<br><span class="pill alerta">Hora liberada: la puede usar otra persona</span>' : ''}</div>
        <div class="acc">${f.movidas[d] ? '' : f.liberadas.includes(d) ? `<button class="btn btn-borde btn-chico" data-recuperar="${d}">Recuperar la hora</button>` : `<button class="btn btn-azul btn-chico" data-mover-fijo="${d}">Mover hora</button><button class="btn btn-borde btn-chico" data-liberar="${d}">Liberar hora</button>`}</div></div>`).join('')}</div>`;
    $('#pagar-mes')?.addEventListener('click', () => {
      const falta = f.mesTotal - f.mesPagado;
      abrir(`<h2>Pagar el mes</h2>${bloquePago(falta)}<button class="btn btn-azul btn-bloque" id="ok">Confirmar el pago</button>`);
      conectarPago(() => { f.estado = 'revision'; f.mesPagado += falta; cerrar(); toast('Recibimos tu comprobante ✓'); refrescar(); });
    });
    $$('[data-mover-fijo]').forEach((b) => (b.onclick = () => elegirReemplazo(semanasFijo(6).find((x) => x.fecha === b.dataset.moverFijo))));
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
    const ok = await fijoLibre(d, hs, c);
    $('#fj-res').innerHTML = ok ? `<p class="nota ok">Libre todas las semanas. <button class="lnk" id="fj-ok">Quiero este horario fijo</button></p>` : '<p class="nota no">No está libre todas las semanas. Probá con otra hora o consultorio.</p>';
    $('#fj-ok')?.addEventListener('click', () => confirmarFijo(d, hs, c));
  };
}
// Liberar la hora de una semana. Con 48 h o más: si el mes todavía no está pago, esa semana no se cobra; si ya está pago, no se devuelve.
// Con menos de 48 h la puede liberar igual, pero se paga.
const mesDelFijo = () => [hoyAR(), st.fijo.desde].sort()[1].slice(0, 7);
function liberarHora(d) {
  const f = st.fijo, valor = P('fijo', f.horas, d), aTiempo = faltanHoras(d, f.horas[0]) >= HORAS_CAMBIO;
  const enElMes = d.slice(0, 7) === mesDelFijo(), pago = enElMes && f.mesPagado >= f.mesTotal;
  const n = f.horas.length, hs = n === 1 ? 'La hora' : `Las ${n} horas`;
  abrir(`<h2>¿Liberar esta hora?</h2><p style="margin:0"><span class="tipo fijo">Fijo</span> <strong>${esc(fechaLarga(d))} · ${esc(rangos(f.horas))}</strong> · ${esc(nombreC(f.cons))}</p>
    <p class="suave" style="margin:6px 0 0">${hs} de ese día ${n === 1 ? 'queda libre' : 'quedan libres'} para otra persona. Las demás semanas siguen siendo tuyas.</p>
    ${!aTiempo ? `<p class="nota no">Faltan menos de ${HORAS_CAMBIO} horas: la podés liberar, pero se paga igual.</p>`
      : pago ? '<p class="nota alerta">Ya pagaste el mes y no se devuelve. Si querés usar esas horas otro día, <strong>movelas</strong> en lugar de liberarlas.</p>'
      : `<p class="nota ok">Esa semana no se te cobra: son ${pesos(valor)} menos.</p>`}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-azul" id="ok">Liberar hora</button><button class="btn btn-borde" id="no">Volver</button></div>`);
  $('#no').onclick = cerrar;
  $('#ok').onclick = () => {
    f.efecto[d] = aTiempo && enElMes && !pago ? valor : 0;
    f.liberadas.push(d); f.mesTotal -= f.efecto[d];
    cerrar(); toast('Hora liberada. ¡Gracias por avisar!'); refrescar();
  };
}
function recuperarHora(d) {
  const f = st.fijo;
  const no = f.horas.some((h) => deOtro(d, h, f.cons)) ? 'Ya la reservó otra persona.' : f.horas.some((h) => mia(d, h, f.cons)) ? 'Ya la reservaste de nuevo como flotante.' : '';
  if (no) return abrir(`<h2>No se puede recuperar</h2><p class="nota no">${no}</p>`);
  f.liberadas = f.liberadas.filter((x) => x !== d); f.mesTotal += f.efecto[d] || 0; delete f.efecto[d];
  toast('Listo: la hora vuelve a ser tuya.'); refrescar();
}

function sueltasDelFijo({ dia, horas, cons, desde }) {
  const sueltas = proximas().filter((r) => r.estado !== 'guardada' && diaSemana(r.fecha) === dia && r.cons === cons && r.horas.join() === horas.join() && r.fecha >= desde);
  return { sueltas, aCuenta: sueltas.filter((r) => r.estado !== 'sinpagar').reduce((t, r) => t + r.precio, 0) };
}
// El fijo es un pedido: lo confirma el equipo y recién después se paga. La reserva flotante, en cambio, es directa.
function confirmarFijo(dia, horas, cons) {
  const desde = proximoDia(dia), c = cuentaFijo(dia, horas, desde), { sueltas, aCuenta } = sueltasDelFijo({ dia, horas, cons, desde });
  abrir(`<h2>Pedir horario fijo</h2>
    <p style="margin:0"><span class="tipo fijo">Fijo</span> <strong>Todos los ${DIAS_PL[dia]} · ${esc(rangos(horas))}</strong> · ${esc(nombreC(cons))}</p>
    <p class="suave" style="margin:4px 0 0">Empieza el ${esc(fechaLarga(desde).toLowerCase())}. ${pesos(c.semanal)} por semana.</p>
    ${sueltas.length ? `<p class="nota ok">Cuando lo confirmemos, ${sueltas.length === 1 ? 'tu reserva suelta' : `tus ${sueltas.length} reservas sueltas`} en ese horario ${sueltas.length === 1 ? 'pasa' : 'pasan'} al fijo${aCuenta ? ` y lo que pagaste (${pesos(aCuenta)}) cuenta para el primer mes` : ''}.</p>` : ''}
    <div class="resumen"><div class="tot" style="border:0;margin:0;padding:0"><span>Primer mes (${c.semanas} ${c.semanas === 1 ? 'semana' : 'semanas'})</span><span>${pesos(c.primerMes)}</span></div></div>
    <p class="nota alerta">Primero lo confirmamos nosotros y te avisamos. Recién ahí pagás el primer mes. Después se paga por mes, del 1 al 10.</p>
    <button class="btn btn-azul btn-bloque" id="ok">Enviar el pedido</button>`);
  $('#ok').onclick = async () => {
    if (!(await fijoLibre(dia, horas, cons))) return loTomaron();
    st.fijo = { dia, horas, cons, desde, mesTotal: c.primerMes, mesPagado: 0, liberadas: [], efecto: {}, movidas: {}, estado: 'pedido' };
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
  horasDe(st.libre.hora, st.libre.dur).forEach((h) => liberados.add(`${st.libre.fecha}|${h}|${st.libre.cons}`));
  pintarCabecera(); window.scrollTo({ top: 0, behavior: 'smooth' });
};

// ---------------------------------------------------------------- demo: lo mismo, por WhatsApp
const whatsapp = crearCharlaWhatsapp({
  $, esc, horaTxt, rangos, fechaLarga, pesos, hoyAR, nombreC, proximas: () => agenda().filter((r) => !r.liberada), agenda, pillTipo, corte,
  nombreCompleto: () => yo.nombre, alias: ALIAS, nombreDia: (f) => DIAS[diaSemana(f)].toLowerCase(),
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
      const c = cons.find((x) => sirve(res, fecha, hs, x));
      if (c) ops.push({ horas: hs, cons: c, dif: res && res.estado !== 'sinpagar' ? P(modalidad(res), hs, fecha) - res.precio : 0 });
    }
    // para mover, hasta 2 horarios; para reservar, hasta 4 repartidos en la franja
    if (res && ops.length > OPCIONES) return [ops[0], ops.at(-1)];
    if (ops.length <= 4) return ops;
    return [0, 1, 2, 3].map((i) => ops[Math.round((i * (ops.length - 1)) / 3)]);
  },
  // Mismas reglas que en la página. Devuelve el motivo si no se pudo.
  async mover(r, f, hs, c) {
    const yaNo = r.tipo === 'fijo' ? st.fijo?.liberadas.includes(r.fecha) : r.estado === 'cancelada';
    const no = yaNo ? 'Esa hora ya la moviste o la cancelaste.' : noSePuedeMover(r);
    if (no) return no;
    if (!(await sigueLibre(r, f, hs, c))) return 'Ese horario se acaba de ocupar. No cambié nada: decime otro día u horario.';
    aplicarCambio(r, f, hs, c, r.estado !== 'sinpagar' && P(modalidad(r), hs, f) > r.precio ? 'revision' : null);
    refrescar(); if (st.tab === 'reservar') buscar();
    return '';
  },
  reservar: (f, hs, c) => { verWhatsapp(false); confirmarReserva(f, hs, c); },
});
function verWhatsapp(si) { $('#wa').classList.toggle('oculto', !si); document.body.style.overflow = si ? 'hidden' : ''; if (si) whatsapp.pintar(); }
function ladoWhatsapp(l) { $('#wa').dataset.lado = l; $$('#wa [data-lado-wa]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ladoWa === l)); whatsapp.pintar(); }
$('#abrir-wa').onclick = () => verWhatsapp(true);
$('#wa-cerrar').onclick = () => verWhatsapp(false);
$$('#wa [data-lado-wa]').forEach((b) => (b.onclick = () => ladoWhatsapp(b.dataset.ladoWa)));


// ---------------------------------------------------------------- necesito ayuda
// Primero lo resuelve la página; si no alcanza, WhatsApp con el mensaje ya escrito (quién es y de qué reserva habla).
// En la demo abre el WhatsApp simulado, para no mandarle datos inventados a la línea real.
function pedirAyuda(motivo, r) {
  const x = r || agenda().find((y) => !y.liberada);
  cerrar(); verWhatsapp(true);
  whatsapp.ayuda(`Hola, soy ${yo.nombre}. ${motivo}.${x ? ` ${r ? 'Es la reserva' : 'Mi próxima reserva es'} del ${fechaLarga(x.fecha).toLowerCase()}, ${rangos(x.horas)}, ${nombreC(x.cons)}.` : ''}`, motivo);
}
function verAyuda() {
  const ir = (tab) => () => { cerrar(); irA(tab); $('.tabs').scrollIntoView({ behavior: 'smooth' }); };
  const T = [
    ['Cambiar o cancelar una hora', `${REGLA} ${esc(textoCambios())}`, 'Ver mis reservas', ir('reservas')],
    ['Pagué y no me figura', 'Cuando subís la captura, la reserva queda como "Comprobante en revisión" y el horario ya es tuyo. Pasa a "Pagada" cuando el equipo lo revisa.', 'Consultar por WhatsApp', () => pedirAyuda('Pagué y no me figura')],
    ['Se me venció el tiempo para pagar', `El horario se guarda ${MINUTOS_PAGO} minutos. Si no llegaste, queda libre y lo podés volver a reservar. Si ya habías transferido, escribinos.`, 'Ya transferí', () => pedirAyuda('Transferí pero se me venció el tiempo')],
    ['Flotante o fijo, ¿cuál me conviene?', 'Flotante: reservás un día y una hora cuando lo necesitás, y pagás cada reserva. Fijo: el mismo día y hora todas las semanas, guardado para vos, a mejor precio y se paga por mes.', 'Ver horario fijo', ir('fijo')],
    ['Tengo un problema en el consultorio', 'Contanos qué pasa y lo vemos.', 'Avisar por WhatsApp', () => pedirAyuda('Tengo un problema en el consultorio')],
  ];
  abrir(`<h2>¿En qué te ayudamos?</h2><div class="ayuda">${T.map(([q, a, b], i) => `<details name="ayuda"><summary>${q}</summary><p>${a}</p><button class="btn btn-borde btn-chico" data-ay="${i}">${b}</button></details>`).join('')}</div>
    <p class="suave" style="margin:14px 0 8px">¿Es otra cosa?</p><button class="btn btn-wa btn-bloque" id="ay-wa">Escribirnos por WhatsApp</button>`);
  $$('#hoja [data-ay]').forEach((b) => (b.onclick = T[Number(b.dataset.ay)][3]));
  $('#ay-wa').onclick = () => pedirAyuda('Necesito ayuda');
}
$('#ayuda').onclick = verAyuda;

// ---------------------------------------------------------------- entrada
const entrar = (quien) => {
  if (quien.cel !== yo.cel) { cambiarA(quien); whatsapp.reiniciar(); }   // otra persona: nunca ve lo del anterior
  $('#v-entrar').classList.add('oculto'); $('#v-app').classList.remove('oculto'); refrescar(); buscar(); };
const acceso = crearAcceso({ $, esc, alEntrar: entrar });
$('#salir').onclick = () => { $('#v-app').classList.add('oculto'); $('#v-entrar').classList.remove('oculto'); acceso.mostrar(); };

const [c, p] = await Promise.all([sb.from('config').select('clave, valor'), sb.from('precios').select('modalidad, franja, valor, vigente_desde')]);
Object.assign(cfg, Object.fromEntries((c.data || []).map((r) => [r.clave, r.valor])));
precios = p.data || [];
for (const q of [{ cel: '1155550001', nombre: 'Laura Gómez', nueva: false }, { cel: '1141234567', nombre: 'Lucía Fernández', nueva: false }]) cambiarA(q);
otros.set(yo.cel, { ...st }); yo.cel = null;
busq.fecha = (() => { let f = sumarDias(hoyAR(), 1); if (diaSemana(f) === 7) f = sumarDias(f, 1); return f; })();
pintarFiltros();
// Enlace directo a la demo de WhatsApp (?demo&wa): entra como Laura
if (new URLSearchParams(location.search).has('wa')) { entrar({ cel: '1155550001', nombre: 'Laura Gómez', nueva: false }); verWhatsapp(true); }
