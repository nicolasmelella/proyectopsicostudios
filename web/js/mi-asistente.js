// Demo de la charla por WhatsApp: el profesional escribe qué hora quiere mover y elige entre los horarios libres.
// La misma charla se ve de los dos lados: el celular del profesional y el panel del equipo, que puede contestar.
// En la demo entiende con reglas (no con IA). Las reglas del negocio las aplica Mi espacio, no este archivo.
import { sumarDias, diaSemana } from './comun.js';

export const normal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const SEMANA = { lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, domingo: 7 };
const DIA = '(lunes|martes|miercoles|jueves|viernes|sabado|domingo|pasado manana|manana|hoy|(?:al |el |para el )?(?:dia siguiente|dia despues|otro dia)|\\d{1,2}\\/\\d{1,2})';
const habil = (f) => (diaSemana(f) === 7 ? sumarDias(f, 1) : f);

// Devuelve { intencion, origen: {fecha|dia|hora}, destino: {fecha|dia|siguiente}, hora, franja, dur }
export function entenderPedido(texto, { hoy }) {
  const t = normal(texto), r = { intencion: null, origen: {}, destino: {}, hora: null, franja: null, dur: null };
  if (/\b(mov|muev|cambi|pasar|pasa|pasam|paso|corr(er|e|o)|desplaz|reprogram|adelant|atras|en vez|no puedo|no llego|no voy)/.test(t)) r.intencion = 'mover';
  else if (/\b(reserv|agend|necesito|quiero|busco|alquil|hay lugar|tenes|tienen)/.test(t)) r.intencion = 'reservar';
  const conHora = (h) => { h = Number(h); return h >= 1 && h <= 7 ? h + 12 : h; };

  const fr = [...t.matchAll(/\b(?:a|por|en|de) la (manana|tarde|noche)\b/g)].at(-1);
  if (fr) r.franja = fr[1];
  // "a la mañana" es una franja, no el día de mañana
  const s = t.replace(/\b(a|por|en|de) la manana\b/g, (m) => '#'.repeat(m.length));

  let corteDestino = null;
  for (const m of s.matchAll(new RegExp(`\\b${DIA}\\b`, 'g'))) {
    const antes = s.slice(0, m.index), esSiguiente = /siguiente|despues|otro dia/.test(m[1]);
    const aDestino = esSiguiente || /\b(al|para|para el|por el|hasta el)\s*$/.test(antes);
    let v;
    if (esSiguiente) v = { siguiente: true };
    else if (m[1] === 'hoy') v = { fecha: hoy };
    else if (m[1] === 'manana') v = { fecha: sumarDias(hoy, 1) };
    else if (m[1] === 'pasado manana') v = { fecha: sumarDias(hoy, 2) };
    else if (m[1].includes('/')) {
      const [d, me] = m[1].split('/').map(Number);
      if (me < 1 || me > 12 || d < 1 || d > 31) continue;
      const arma = (a) => `${a}-${String(me).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      let f = arma(Number(hoy.slice(0, 4))); if (f < hoy) f = arma(Number(hoy.slice(0, 4)) + 1);
      if (new Date(f + 'T12:00:00Z').toISOString().slice(0, 10) !== f) continue;
      v = { fecha: f };
    } else v = { dia: SEMANA[m[1]] };
    if (aDestino || r.intencion !== 'mover') { r.destino = v; corteDestino ??= m.index; } else if (!Object.keys(r.origen).length) r.origen = v;
  }
  // "de 9 a 10": antes del día nuevo habla del turno que ya tiene; después, del horario que quiere
  for (const m of s.matchAll(/\b(?:de|entre)\s+(?:las\s+)?(\d{1,2})(?::00)?\s*(?:a|y)\s*(?:las\s+)?(\d{1,2})(?::00)?\b(?!\/)/g)) {
    const a = conHora(m[1]), b = conHora(m[2]);
    if (b <= a || b > 24) continue;
    if (r.intencion === 'mover' && (corteDestino === null || m.index < corteDestino) && r.origen.hora === undefined) r.origen.hora = a;
    else { r.hora = a; r.dur = b - a; }
  }
  const las = [...s.matchAll(/\b(a|de) las? (\d{1,2})\b(?!\/)/g)].filter((m) => !/\d\s*$/.test(s.slice(0, m.index).replace(/\d{1,2}\/\d{1,2}/g, '#')));
  for (const m of las) {
    const resto = s.slice(m.index + m[0].length);
    if (/^(:00)?\s*(a|y)\s*(las\s+)?\d/.test(resto)) continue;   // ya se leyó como rango
    if (m[1] === 'de' && r.intencion === 'mover') r.origen.hora ??= conHora(m[2]); else r.hora = conHora(m[2]);
  }
  const d = s.match(/\b(\d|una|dos|tres|cuatro)\s*(?:hs|horas?)\b/);
  if (d && !r.dur) r.dur = { una: 1, dos: 2, tres: 3, cuatro: 4 }[d[1]] || Number(d[1]) || null;
  return r;
}

// Las reservas que pueden ser "la que quiere mover"
export function buscarOrigen(origen, reservas) {
  return reservas.filter((r) => (!origen.fecha || r.fecha === origen.fecha) && (!origen.dia || diaSemana(r.fecha) === origen.dia)
    && (origen.hora === undefined || r.horas.includes(origen.hora)));
}
export function fechaDestino(destino, { hoy, desde }) {
  if (destino.fecha) return destino.fecha;
  if (destino.siguiente) return habil(sumarDias(desde || hoy, 1));
  if (destino.dia) { let f = sumarDias(hoy, 1); while (diaSemana(f) !== destino.dia) f = sumarDias(f, 1); return f; }
  return null;
}

export function crearCharlaWhatsapp(d) {
  const { $, esc, horaTxt, rangos, fechaLarga, pesos, hoyAR } = d;
  const chat = [];   // { de: 'cliente' | 'auto' | 'equipo' | 'nota', html, botones, hora }
  let p = null;      // pedido en curso: { intencion, res, fecha, hora, franja, dur }
  let pausa = false, atender = '', fallos = 0;   // pausa: contesta una persona y el automático se calla
  const turno = (r) => `${fechaLarga(r.fecha).toLowerCase()}, ${rangos(r.horas)}`;
  const ahora = () => new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' });
  const sumar = (de, html, botones = []) => { chat.forEach((m) => { m.botones = []; }); chat.push({ de, html, botones, hora: ahora() }); pintar(); };
  const decir = (html, botones) => { if (!pausa) sumar('auto', html, botones); };
  const decirYo = (t) => sumar('cliente', esc(t));
  function pasarAlEquipo(motivo) { p = null; fallos = 0; decir('Le paso tu mensaje al equipo y te responden por acá.'); atender = motivo; pintar(); }

  function pintar() {
    const burbuja = (m, i, panel) => (m.de === 'nota' ? `<div class="wa-nota">${m.html}</div>`
      : `<div class="wa-m ${panel ? (m.de === 'cliente' ? '' : 'mia') : (m.de === 'cliente' ? 'mia' : '')} ${m.de}">${panel && m.de !== 'cliente' ? `<small class="wa-de">${m.de === 'auto' ? 'Automático' : 'Equipo'}</small>` : ''}${m.html}<small class="wa-hora">${m.hora}</small></div>${!panel && m.botones.length
        ? `<div class="wa-ops">${m.botones.map((b, k) => `<button type="button" data-wa="${i}-${k}">${esc(b.t)}</button>`).join('')}</div>` : ''}`);
    const cel = $('#wa-cel'), pan = $('#wa-panel');
    cel.innerHTML = chat.filter((m) => m.de !== 'nota').length ? chat.map((m, i) => (m.de === 'nota' ? '' : burbuja(m, i, false))).join('') : '<div class="wa-nota">Escribile a Psico Studios, o tocá un ejemplo de abajo.</div>';
    pan.innerHTML = chat.length ? chat.map((m, i) => burbuja(m, i, true)).join('') : '<div class="wa-nota">Cuando escriba, la charla aparece acá.</div>';
    cel.querySelectorAll('[data-wa]').forEach((b) => (b.onclick = () => { const [i, k] = b.dataset.wa.split('-').map(Number); chat[i].botones[k]?.fn(); }));
    [cel, pan].forEach((c) => { c.scrollTop = c.scrollHeight; });
    $('#wa-quien').textContent = d.nombreCompleto();
    $('#wa-estado').innerHTML = atender ? `<span class="pill no">Para atender</span> ${esc(atender)}` : pausa ? '<span class="pill alerta">Lo atiende el equipo</span> El automático está callado en este chat.' : '<span class="pill ok">Contesta el automático</span> Si ustedes escriben, se calla.';
    $('#wa-devolver').classList.toggle('oculto', !pausa);
    const r = d.proximas().find((x) => !d.puedeMover(x));
    const ej = [r && `Quiero mover lo del ${d.nombreDia(r.fecha)} ${fechaLarga(r.fecha).match(/\d+/)[0]}/${Number(r.fecha.slice(5, 7))} al día siguiente a la tarde`, '¿Cuándo son mis reservas?', 'Quiero hablar con una persona'].filter(Boolean);
    $('#wa-ejemplos').innerHTML = ej.map((t) => `<button type="button" class="lnk">${esc(t)}</button>`).join('');
    $('#wa-ejemplos').querySelectorAll('button').forEach((b, i) => (b.onclick = () => recibir(ej[i])));
  }

  async function recibir(texto) {
    decirYo(texto);
    if (pausa) { atender = 'Escribió de nuevo.'; return pintar(); }   // lo está atendiendo una persona
    if (/\b(persona|humano|alguien|encargad|duen[oa]|equipo|reclamo|queja)/.test(normal(texto))) return pasarAlEquipo('Quiere hablar con una persona.');
    const e = entenderPedido(texto, { hoy: hoyAR() });
    if (/\b(mis reservas|cuando (es|son|tengo)|que tengo)\b/.test(normal(texto)) && e.intencion !== 'mover') {
      p = null; const rs = d.agenda();
      return decir(rs.length ? `Tus próximas reservas:<br>${rs.map((r) => `• ${esc(turno(r))} · ${esc(d.nombreC(r.cons))} ${d.pillTipo(r)}`).join('<br>')}` : 'No tenés reservas próximas.');
    }
    // Respuesta a una pregunta del asistente ("el viernes", "a la tarde"): completa el pedido que estaba en curso
    const sigue = p && (!e.intencion || e.intencion === p.intencion) && (p.intencion === 'reservar' || (p.res && !Object.keys(e.origen).some((k) => k === 'hora')));
    if (sigue) {
      const dest = Object.keys(e.destino).length ? e.destino : Object.keys(e.origen).length ? e.origen : null;
      if (dest) { p.fecha = fechaDestino(dest, { hoy: hoyAR(), desde: p.res?.fecha }); p.hora = null; }
      if (e.franja) { p.franja = e.franja; p.hora = null; }
      if (e.hora) p.hora = e.hora;
      if (e.dur && !p.res) p.dur = e.dur;
      if (!dest && !e.franja && !e.hora && !(e.dur && !p.res)) return decir('No te entendí. Decime un día y si preferís mañana o tarde, por ejemplo "el viernes a la tarde".');
      return avanzar();
    }
    if (!e.intencion && ++fallos > 1) return pasarAlEquipo('No le entendí dos veces.');
    if (!e.intencion) return decir('Puedo mover una reserva o buscarte un horario libre. Por ejemplo: "mover lo del jueves al viernes a la tarde".');
    fallos = 0;
    p = { intencion: e.intencion, res: null, fecha: null, hora: e.hora, franja: e.franja, dur: e.dur, destino: e.destino };
    if (e.intencion === 'mover') {
      const todas = d.proximas(), c = buscarOrigen(e.origen, todas);
      if (!todas.length) { p = null; return decir('No tenés reservas próximas para mover.'); }
      if (c.length !== 1) return decir(c.length ? '¿Cuál querés mover?' : 'No encontré una reserva tuya en ese día y horario. ¿Es alguna de estas?', (c.length ? c : todas).slice(0, 5).map((r) => ({ t: turno(r), fn: () => { decirYo(turno(r)); p.res = r; avanzar(); } })));
      p.res = c[0];
    }
    return avanzar();
  }

  async function avanzar() {
    if (p.res) { const no = d.puedeMover(p.res); if (no) { p = null; return decir(`${esc(no)} Si es una urgencia, escribí "quiero hablar con una persona".`); } }
    p.fecha ??= fechaDestino(p.destino || {}, { hoy: hoyAR(), desde: p.res?.fecha }) || (p.res && (p.hora || p.franja) ? p.res.fecha : null);
    p.destino = null;
    if (!p.fecha) return decir(p.res ? `Encontré tu reserva: <strong>${esc(turno(p.res))}</strong>. ¿A qué día la pasamos?` : '¿Qué día lo necesitás?');
    if (p.fecha < hoyAR()) { p.fecha = null; return decir('Ese día ya pasó. ¿Qué otro día te sirve?'); }
    if (p.fecha > d.fechaMax()) { p.fecha = null; return decir(`Se puede reservar hasta el ${esc(fechaLarga(d.fechaMax()).toLowerCase())}. ¿Qué otro día te sirve?`); }
    if (diaSemana(p.fecha) === 7) { p.fecha = null; return decir('Los domingos está cerrado. ¿Qué otro día te sirve?'); }
    const dur = p.res ? p.res.horas.length : p.dur || 1;
    let ops = await d.buscarLibres({ fecha: p.fecha, dur, hora: p.hora, franja: p.franja, res: p.res }), fecha = p.fecha, aviso = '';
    if (!ops.length && p.hora) { ops = await d.buscarLibres({ fecha, dur, franja: p.hora < d.corte() ? 'manana' : 'tarde', res: p.res }); aviso = `A las ${horaTxt(p.hora)} no hay lugar. `; }
    for (let i = 1; !ops.length && i <= 6; i++) {
      const f = sumarDias(p.fecha, i);
      if (diaSemana(f) === 7 || f > d.fechaMax()) continue;
      ops = await d.buscarLibres({ fecha: f, dur, franja: p.franja, res: p.res });
      if (ops.length) { aviso = `El ${fechaLarga(p.fecha).toLowerCase()} no hay lugar. `; fecha = f; }
    }
    if (!ops.length) return decir('No encontré lugar en esos días. Probá con otro horario, o decime otro día.');
    const condicion = p.res ? d.condicion(p.res) : '';
    decir(`${esc(aviso)}${p.res ? `Para mover tu reserva del <strong>${esc(turno(p.res))}</strong>, el` : 'El'} <strong>${esc(fechaLarga(fecha).toLowerCase())}</strong> está libre:${condicion ? `<br><small>${esc(condicion)}</small>` : ''}`,
      [...ops.map((o) => ({ t: `${rangos(o.horas)} · ${d.nombreC(o.cons)}${o.dif > 0 ? ` · ${pesos(o.dif)} más` : ''}`, fn: () => elegir(fecha, o) })),
        { t: 'Otro día', fn: () => { decirYo('Otro día'); p.fecha = null; p.hora = null; decir('¿Qué día te sirve?'); } }]);
  }

  function elegir(fecha, o) {
    decirYo(`${rangos(o.horas)} en el ${d.nombreC(o.cons)}`);
    const pedido = p;
    // Reservar no se hace por chat: se manda el enlace, así paga y confirma en la página
    if (!pedido.res) { p = null; return decir(`Ese horario está libre. Para reservarlo y pagarlo, entrá acá:`, [{ t: 'Abrir la página', fn: () => d.reservar(fecha, o.horas, o.cons) }]); }
    const nuevo = `<strong>${esc(fechaLarga(fecha).toLowerCase())}, ${esc(rangos(o.horas))}</strong> · ${esc(d.nombreC(o.cons))}`;
    const no = { t: 'Dejala como estaba', fn: () => { decirYo('Dejala como estaba'); p = null; decir('Perfecto, no cambié nada.'); } };
    const mover = async (dicho) => {
      decirYo(dicho); p = null;
      const error = await d.mover(pedido.res, fecha, o.horas, o.cons);
      if (error) return decir(esc(error));
      decir(`Listo ✓ Tu hora quedó para el ${nuevo}.${o.dif > 0 ? ' El equipo revisa tu comprobante.' : ''}<br><small>${esc(d.quedan())}</small>`);
      sumar('nota', `Cambio hecho: del ${esc(pedido.antes)} al ${nuevo}${o.dif > 0 ? ` · comprobante de ${pesos(o.dif)} para revisar` : ''}`);
    };
    pedido.antes = turno(pedido.res);
    const pregunta = `Confirmá el cambio:<br>Antes: ${esc(pedido.antes)} · ${esc(d.nombreC(pedido.res.cons))}<br>Ahora: ${nuevo}`;
    if (o.dif <= 0) return decir(`${pregunta}<br>No pagás nada más.`, [{ t: 'Confirmar', fn: () => mover('Confirmar') }, no]);
    decir(`${pregunta}<br><br>Cuesta ${pesos(o.dif)} más. Transferí a <strong>${d.alias}</strong> y mandame la captura por acá. Hasta entonces tu reserva queda como estaba.`, [{ t: '📷 Mandar captura de prueba', fn: () => mover('📷 Captura de la transferencia') }, no]);
  }

  // El equipo contesta desde el panel: el automático se calla en este chat hasta que se lo devuelvan
  function contestar(t) {
    if (!pausa) { pausa = true; p = null; }
    atender = ''; sumar('equipo', esc(t));
  }
  const enviar = (form, campo, fn) => { $(form).onsubmit = (e) => { e.preventDefault(); const t = $(campo).value.trim(); if (!t) return; $(campo).value = ''; fn(t); }; };
  enviar('#wa-form', '#wa-texto', recibir);
  enviar('#wa-form-panel', '#wa-texto-panel', contestar);
  $('#wa-devolver').onclick = () => { pausa = false; atender = ''; sumar('nota', 'El equipo le devolvió el chat al automático'); };
  // "Necesito ayuda" desde la página: llega con el mensaje escrito y queda para que lo atienda una persona
  const ayuda = (texto, motivo) => { decirYo(texto); if (pausa) { atender = `${motivo}.`; pintar(); } else pasarAlEquipo(`${motivo}.`); };
  return { ayuda, reiniciar() { chat.length = 0; p = null; pausa = false; atender = ''; fallos = 0; }, pintar };
}
