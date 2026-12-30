// "Cargar escribiendo": el equipo escribe la reserva como le sale y se arma sola.
// Ej: "Analía martes 8 a 12 fijo, ya pagó". Interpreta, revisa que esté libre, muestra un resumen y guarda al confirmar.
// Hoy interpreta con reglas (sin costo). Se puede cambiar por la IA sin tocar la pantalla: interpretar() devuelve lo mismo.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MEDIO = { transferencia: 'Transferencia', efectivo: 'Efectivo', mercadopago: 'Mercado Pago', otro: 'Otro' };
const DIAS_N = { lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
import { esDemo } from './comun.js';
export const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const sumar = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diaDe = (f) => { const d = new Date(f + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };
const pad = (n) => String(n).padStart(2, '0');
// Día y mes sin año: el próximo que venga (si ya pasó este año, el año que viene)
const fechaDM = (d, m, hoy) => { let y = Number(hoy.slice(0, 4)); let f = `${y}-${pad(m)}-${pad(d)}`; if (f < hoy) f = `${y + 1}-${pad(m)}-${pad(d)}`; return f; };
const proximo = (dia, hoy) => { let f = hoy; for (let i = 0; i < 7 && diaDe(f) !== dia; i++) f = sumar(f, 1); return f; };
const numeros = (s) => (s.match(/\d+/g) || []).map(Number);

// Texto → lo que se entendió (solo lo que aparece; lo demás queda sin definir)
export function interpretar(texto, { hoy, profesionales = [], consultorios = [], apertura = 8 }) {
  const orig = String(texto || '');
  let t = ' ' + normal(orig).replace(/[,;.!?]+(?=\s|$)/g, ' ') + ' ';
  const out = {};
  const sacar = (re) => { t = t.replace(re, ' '); };

  // WhatsApp: 8 a 13 dígitos (se aceptan 11 2345-6789 o 11-2345-6789)
  let m = t.match(/(?:\+?54\s?9?\s?)?\b(?:\d{8,13}|\d{2,4}[\s-]\d{4}[\s-]?\d{4})\b/);
  if (m) { out.whatsapp = m[0].replace(/\D/g, '').replace(/^549?(?=\d{10}$)/, ''); sacar(m[0]); }

  // Plata: "pagó 20000", "pagó $20.000", "dejó 10 mil"
  m = t.match(/\b(?:pago|abono|dejo|transfirio|pagaron|seno)\s*(?:\$\s*)?(\d[\d.]*)\s*(mil|k)?\b/);
  if (m) { out.pago = Number(m[1].replace(/\./g, '')) * (m[2] ? 1000 : 1); sacar(m[0]); }
  if (out.pago === undefined && /\b(no pago|sin pagar|todavia no pago|aun no pago|debe todo|paga despues|pendiente de pago|sin pago)\b/.test(t)) {
    out.pago = 0; sacar(/\b(no pago|sin pagar|todavia no pago|aun no pago|debe todo|paga despues|pendiente de pago|sin pago)\b/);
  }
  if (out.pago === undefined && /\b(ya pago|pago todo|pago el total|pago completo|pago el mes|esta pago|pagado|pago)\b/.test(t)) {
    out.pago = 'todo'; sacar(/\b(ya pago|pago todo|pago el total|pago completo|pago el mes|esta pago|pagado|pago)\b/);
  }
  if (/\befectivo\b/.test(t)) { out.medio = 'efectivo'; sacar(/\b(en )?efectivo\b/); }
  else if (/\b(mp|mercado ?pago)\b/.test(t)) { out.medio = 'mercadopago'; sacar(/\b(por |con )?(mp|mercado ?pago)\b/); }
  else if (/\btransf\w*\b/.test(t)) { out.medio = 'transferencia'; sacar(/\b(por )?transf\w*\b/); }

  // Fecha límite de pago: "paga hasta el 15", "hasta el 20/1"
  m = t.match(/\b(?:paga |pagar |tiene hasta |vence )?hasta el (\d{1,2})(?:\/(\d{1,2}))?\b/);
  if (m) {
    const d = Number(m[1]);
    let f;
    if (m[2]) f = fechaDM(d, Number(m[2]), hoy);
    else { const y = Number(hoy.slice(0, 4)), mm = Number(hoy.slice(5, 7)); f = `${y}-${pad(mm)}-${pad(d)}`; if (f < hoy) f = mm === 12 ? `${y + 1}-01-${pad(d)}` : `${y}-${pad(mm + 1)}-${pad(d)}`; }
    out.hasta = f; sacar(m[0]);
  }

  // Semanas del fijo: "sin la semana 2", "solo semanas 1 y 2"
  m = t.match(/\b(?:sin|menos|saca(?:r|le)?)\s+(?:la |las )?semanas?\s+([\d\s,y]+)/);
  if (m) { out.sinSemanas = numeros(m[1]); sacar(m[0]); }
  m = t.match(/\b(?:solo|solamente)\s+(?:la |las )?semanas?\s+([\d\s,y]+)/);
  if (m) { out.soloSemanas = numeros(m[1]); sacar(m[0]); }
  m = t.match(/\b(\d)\s+semanas?\b/);
  if (m && !out.soloSemanas) { out.cantSemanas = Number(m[1]); sacar(m[0]); }

  // Consultorio: "consultorio 2", "c2", "cons 3", "salón"
  m = t.match(/\b(?:consultorio|cons|c)\s*(\d)\b/);
  if (m) { const c = consultorios.find((x) => numeros(x.nombre)[0] === Number(m[1])); if (c) out.consultorio = c.id; sacar(m[0]); }
  else if (/\bsalon\b/.test(t)) { const c = consultorios.find((x) => normal(x.nombre).includes('salon')); if (c) out.consultorio = c.id; sacar(/\b(el )?salon\b/); }

  // Tipo
  if (/\b(fijo|fija|todos los|todas las semanas|cada semana)\b/.test(t)) { out.modo = 'fijo'; sacar(/\b(horario )?(fijo|fija)\b|\btodas las semanas\b|\bcada semana\b/); t = t.replace(/\btodos los\b/, ' '); }
  else if (/\b(suelta|por horas|eventual)\b/.test(t)) { out.modo = 'horas'; sacar(/\b(suelta|por horas|eventual)\b/); }

  // Fecha
  m = t.match(/\b(?:el |desde el )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m) {
    out.fecha = m[3] ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}` : fechaDM(Number(m[1]), Number(m[2]), hoy); sacar(m[0]);
  } else if ((m = t.match(new RegExp(`\\b(?:el |desde el )?(\\d{1,2}) de (${MESES.join('|')})\\b`)))) {
    out.fecha = fechaDM(Number(m[1]), MESES.indexOf(m[2]) + 1, hoy); sacar(m[0]);
  } else if (/\bpasado manana\b/.test(t)) { out.fecha = sumar(hoy, 2); sacar(/\bpasado manana\b/); }
  else if (/\bhoy\b/.test(t)) { out.fecha = hoy; sacar(/\bhoy\b/); }
  else if (/\bmanana\b/.test(t.replace(/\b(a|por|de|en) la manana\b/g, ' '))) { t = t.replace(/\b(a|por|de|en) la manana\b/g, ' '); out.fecha = sumar(hoy, 1); sacar(/\bmanana\b/); }
  m = t.match(/\b(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b/);
  if (m) {
    const nombre = m[1].replace(/^(sabado|domingo)s$/, '$1');
    if (nombre === 'domingo') out.domingo = true;
    else if (DIAS_N[nombre]) { out.dia = DIAS_N[nombre]; if (!out.fecha) out.fecha = proximo(out.dia, hoy); }
    sacar(new RegExp(`\\b(el |los )?${m[1]}\\b`));
  }

  // Horas: "8 a 12", "de 14 a 17", "14-17", "a las 10, 2 horas", "10 a 12hs"
  const hora = (n) => (n < apertura && n <= 9 ? n + 12 : n);
  m = t.match(/\b(?:de |desde )?(\d{1,2})(?::00)?\s*(?:hs?)?\s*(?:a|-|hasta)\s*(\d{1,2})(?::00)?\s*(?:hs?)?\b/);
  if (m) {
    let a = hora(Number(m[1])), b = hora(Number(m[2])); if (b <= a && b + 12 > a) b += 12;
    if (b > a && b - a <= 13) out.horas = Array.from({ length: b - a }, (_, i) => a + i);
    sacar(m[0]);
  } else if ((m = t.match(/\b(?:a las |desde las |las )(\d{1,2})(?::00)?\b/))) {
    const a = hora(Number(m[1])); sacar(m[0]);
    const d = t.match(/\b(\d{1,2})\s*(?:h|hs|horas?)\b/) || t.match(/\b(una|dos|tres|cuatro) horas?\b/);
    const n = d ? (Number(d[1]) || ['una', 'dos', 'tres', 'cuatro'].indexOf(d[1]) + 1) : 1;
    if (d) sacar(d[0]);
    out.horas = Array.from({ length: n }, (_, i) => a + i);
  }

  // Quién: alguien que ya vino (por nombre completo o por un nombre/apellido que no se repita)
  const { prof, parecidos } = buscarPersona(orig, profesionales);
  if (parecidos) out.parecidos = parecidos;
  if (prof) { out.nombre = prof.nombre; out.profesional = prof; if (!out.whatsapp) out.whatsapp = prof.whatsapp || undefined; }
  else {
    // Si no existe: las primeras palabras con mayúscula o antes del día/hora
    const corte = orig.split(/\s+(?:el|los|las|todos|todas|cada|para|de|desde|a|hoy|mañana|manana|pasado|fijo|lunes|martes|miércoles|miercoles|jueves|viernes|s[aá]bados?|consultorio|c\d|\d)\b/i)[0];
    const nom = corte.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñÜü' ]/g, ' ').trim().split(/\s+/).slice(0, 3).join(' ');
    if (nom && nom.length >= 3 && !/^(ya|no|hoy|el|la|sin|solo|paga|pago|pagó|consultorio|semana)$/i.test(nom.split(' ')[0])) out.nombre = nom.split(' ').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  }
  return out;
}

// Busca a alguien que ya vino en un texto: nombre completo, o un nombre/apellido que no se repita
export function buscarPersona(texto, profesionales = []) {
  const tn = normal(texto);
  const prof = profesionales.find((p) => tn.includes(normal(p.nombre)));
  if (prof) return { prof };
  const palabras = new Set(tn.split(/[^a-zñ]+/).filter((w) => w.length >= 3));
  const cand = profesionales.filter((p) => normal(p.nombre).split(' ').some((w) => w.length >= 3 && palabras.has(w)));
  if (cand.length === 1) return { prof: cand[0] };
  return cand.length > 1 ? { parecidos: cand.slice(0, 4).map((p) => p.nombre) } : {};
}

// Lo que devuelve la IA (cargar-ia) → el mismo formato que interpretar()
export function desdeIA(x, { profesionales = [], consultorios = [] }) {
  const out = {};
  if (x.nombre) {
    const { prof, parecidos } = buscarPersona(x.nombre, profesionales);
    if (prof) { out.nombre = prof.nombre; out.profesional = prof; out.whatsapp = prof.whatsapp || undefined; }
    else { out.nombre = x.nombre; if (parecidos) out.parecidos = parecidos; }
  }
  if (x.whatsapp) out.whatsapp = x.whatsapp;
  if (x.modo) out.modo = x.modo;
  if (x.fecha) { out.fecha = x.fecha; out.dia = diaDe(x.fecha); if (out.dia === 7) { out.domingo = true; delete out.dia; } }
  if (x.horas) out.horas = x.horas;
  if (x.consultorio) { const c = x.consultorio === 6 ? consultorios.find((k) => normal(k.nombre).includes('salon')) : consultorios.find((k) => numeros(k.nombre)[0] === x.consultorio); if (c) out.consultorio = c.id; }
  if (x.pago !== null && x.pago !== undefined) out.pago = x.pago;
  if (x.medio) out.medio = x.medio;
  if (x.hasta) out.hasta = x.hasta;
  if (x.sin_semanas) out.sinSemanas = x.sin_semanas;
  if (x.solo_semanas) out.soloSemanas = x.solo_semanas;
  return out;
}

// Primero la IA (si está); si no responde a tiempo o falla, las reglas
async function entender(sb, texto, borrador, ctx) {
  if (!esDemo()) {
    try {
      const b = borrador ? { nombre: borrador.nombre, modo: borrador.modo, fecha: borrador.fecha, horas: borrador.horas, pago: borrador.pago } : null;
      const espera = new Promise((_, no) => setTimeout(() => no(new Error('tarde')), 9000));
      const { data, error } = await Promise.race([sb.functions.invoke('cargar-ia', { body: { texto: texto.slice(0, 400), borrador: b } }), espera]);
      if (!error && data && 'horas' in data && 'nombre' in data) return { ...desdeIA(data, ctx), con: 'ia' };
    } catch { /* sigue con las reglas */ }
  }
  return { ...interpretar(texto, ctx), con: 'reglas' };
}

// Varios días en una frase ("los viernes de 6 a 7 y los lunes de 5 a 6"): un horario por día.
// Lo común (quién, fijo, pago) sale de la frase entera; día, horas y consultorio de cada parte.
export function partirPorDias(texto, ctx) {
  const re = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?)\b/gi;
  const pos = [...texto.matchAll(re)].map((m) => m.index);
  if (pos.length < 2) return null;
  const prefijo = texto.slice(0, pos[0]);
  const partes = pos.map((p, i) => texto.slice(p, pos[i + 1] ?? texto.length).replace(/\s*,?\s*\by\s*(los|las|el|la)?\s*$/i, ''));
  if (!partes.every((x) => /\d/.test(x))) return null;
  const comun = interpretar(texto, ctx);
  return partes.map((x) => {
    const cada = interpretar(prefijo + ' ' + x, ctx);
    const out = { ...comun };
    for (const k of ['fecha', 'dia', 'horas', 'domingo', 'consultorio', 'sinSemanas', 'soloSemanas', 'cantSemanas']) {
      if (cada[k] !== undefined) out[k] = cada[k]; else if (k !== 'consultorio') delete out[k];
    }
    return out;
  });
}

// Junta lo que se entendió ahora con lo que ya estaba (para corregir escribiendo: "consultorio 2", "1134567890")
export function sumarAlBorrador(b, n) {
  const r = { ...b };
  for (const [k, v] of Object.entries(n)) if (v !== undefined && k !== 'parecidos') r[k] = v;
  if (n.nombre && !n.profesional && b.profesional && n.nombre !== b.nombre) { delete r.profesional; if (!n.whatsapp) delete r.whatsapp; }
  if (n.dia && !n.fecha) r.fecha = undefined;
  r.parecidos = n.parecidos;
  return r;
}

// Pantalla (arriba de la Agenda)
export function crearCargaEscribiendo(dep) {
  const { $, esc, pesos, rangos, fechaLarga, fechaCorta, DIAS, st, llamar, sb, toast, alGuardar, abrirFormulario } = dep;
  let borrador = null, resumen = null, precios = null, sinCobro = null, cola = [];
  const caja = $('#carga-ia');
  if (!caja) return;
  const resp = $('#ci-resp'), txt = $('#ci-texto');
  const consNombre = (id) => st.consultorios.find((c) => c.id === id)?.nombre || '';
  const franja = (h) => (h < Number(st.cfg.hora_fin_manana || 13) ? 'manana' : 'tarde');
  const precioDe = (h, f, modo) => precios.find((p) => p.modalidad === (modo === 'fijo' ? 'fijo' : 'suelta') && p.franja === franja(h) && p.vigente_desde <= f)?.valor || 0;
  const semanasDe = (f) => { const out = []; for (let d = f; d.slice(0, 7) === f.slice(0, 7); d = dep.sumarDias(d, 7)) out.push(d); return out; };

  const burbuja = (quien, html) => { resp.insertAdjacentHTML('beforeend', `<div class="ci-msg ci-${quien}">${html}</div>`); resp.lastElementChild.scrollIntoView({ block: 'nearest' }); };

  async function armar() {
    const b = borrador, avisos = [], faltan = [];
    const modo = b.modo || 'horas';
    if (b.domingo) avisos.push('Los domingos está cerrado.');
    if (!b.nombre) faltan.push('quién');
    else if (!b.profesional && !b.whatsapp) faltan.push(`el WhatsApp de ${b.nombre.split(' ')[0]} (es nueva/o)`);
    if (b.parecidos?.length && !b.profesional) avisos.push(`Hay varias personas parecidas: ${b.parecidos.map(esc).join(', ')}. Escribí el nombre completo.`);
    let fecha = b.fecha;
    if (fecha && b.dia && dep.diaSemana(fecha) !== b.dia) fecha = undefined;
    if (!fecha) faltan.push('el día');
    if (!b.horas?.length) faltan.push('el horario');
    if (fecha && fecha < dep.hoyAR()) avisos.push('Esa fecha ya pasó.');
    if (fecha && dep.diaSemana(fecha) === 7) avisos.push('Los domingos está cerrado.');
    const ap = Number(st.cfg.hora_apertura || 8), ci = Number(st.cfg.hora_cierre || 21);
    if (b.horas?.some((h) => h < ap || h >= ci)) avisos.push(`Abrimos de ${ap} a ${ci} hs.`);

    // Semanas (fijo): todas las del primer mes, menos las que se sacan
    let semanas = [];
    if (!sinCobro) {
      try { sinCobro = new Map(((await llamar('dias_sin_cobro', {})) || []).map((d) => [d.fecha, (d.cierre || 'Sin cobro').replace(/^Sin cobro:?\s*/, '') || 'sin cobro'])); }
      catch { sinCobro = new Map(); }
    }
    if (modo === 'fijo' && fecha) {
      const todas = semanasDe(fecha);
      semanas = todas.filter((_, i) => (b.soloSemanas ? b.soloSemanas.includes(i + 1) : b.cantSemanas ? i < b.cantSemanas : !(b.sinSemanas || []).includes(i + 1)));
      if (!semanas.length) semanas = [todas[0]];
    }
    // Libre u ocupado
    let consultorio = b.consultorio, ocupado = [], libres = [], elegidoSolo = false;
    if (fecha && b.horas?.length && !avisos.length) {
      const fechas = modo === 'fijo' ? semanas : [fecha];
      const filas = (await llamar('agenda', { p_desde: fechas[0], p_hasta: fechas[fechas.length - 1] })).filter((f) => f.tipo !== 'liberado' && fechas.includes(f.fecha) && b.horas.includes(f.hora)
        && !(modo === 'fijo' && f.tipo === 'bloqueo' && sinCobro.has(f.fecha)));   // el día sin cobro no frena el fijo: esa semana se saltea
      const ocupa = (c) => filas.filter((f) => f.consultorio_id === c);
      const activos = st.consultorios.filter((c) => c.activo);
      libres = activos.filter((c) => !ocupa(c.id).length);
      if (!consultorio && libres.length) { consultorio = libres[0].id; elegidoSolo = true; }
      if (consultorio) ocupado = ocupa(consultorio);
      if (!consultorio) avisos.push('No hay ningún consultorio libre en ese horario.');
    }
    if (!consultorio && !avisos.length && fecha && b.horas?.length) faltan.push('el consultorio');

    // Precio
    let detalle = '', aPagar = 0, semanal = 0;
    if (fecha && b.horas?.length) {
      if (!precios) precios = (await sb.from('precios').select('*').order('vigente_desde', { ascending: false })).data || [];
      const g = new Map();
      for (const h of b.horas) { const v = precioDe(h, fecha, modo); const k = franja(h) + '|' + v; g.set(k, (g.get(k) || 0) + 1); }
      detalle = [...g.entries()].map(([k, n]) => { const [fr, v] = k.split('|'); return `${n} h${g.size > 1 ? (fr === 'manana' ? ' mañana' : ' tarde') : ''} × ${pesos(Number(v))}`; }).join(' + ');
      semanal = b.horas.reduce((t, h) => t + precioDe(h, fecha, modo), 0);
      aPagar = modo === 'fijo' ? semanal * semanas.filter((d) => !sinCobro.has(d)).length : semanal;
    }
    const pagado = b.pago === 'todo' ? aPagar : Math.min(Number(b.pago) || 0, aPagar || Infinity);
    const hasta = modo === 'fijo' && pagado < aPagar ? (b.hasta || (fecha && fecha > dep.hoyAR() ? fecha : dep.hoyAR())) : null;
    resumen = { modo, fecha, semanas, consultorio, aPagar, pagado, hasta, nombre: b.nombre, whatsapp: b.whatsapp, medio: b.medio || 'transferencia',
      listo: !faltan.length && !avisos.length && !ocupado.length };

    // Tarjeta
    const fila = (k, v, mal) => `<div class="ci-fila${mal ? ' ci-mal' : ''}"><span>${k}</span><strong>${v}</strong></div>`;
    const quien = !b.nombre ? '—' : b.profesional ? `${esc(b.nombre)} <span class="quien-ok">✓ ya vino</span>`
      : `${esc(b.nombre)} <span class="pill pill-alerta">nueva/o</span>`;
    const libresTxt = libres.filter((c) => c.id !== consultorio).slice(0, 4).map((c) => esc(c.nombre)).join(', ');
    let html = `<div class="ci-card"><p class="ci-tit">${modo === 'fijo' ? 'Horario fijo' : 'Reserva por horas'}${b.con === 'ia' ? ' <span class="ci-con">✦ entendido con IA</span>' : ''}</p>
      ${fila('Quién', quien, !b.nombre)}
      ${b.whatsapp ? fila('WhatsApp', esc(b.whatsapp)) : ''}
      ${fila(modo === 'fijo' ? 'Día' : 'Fecha', fecha ? (modo === 'fijo' ? `Todos los ${DIAS[dep.diaSemana(fecha)].toLowerCase()}, desde el ${fechaCorta(fecha)}` : fechaLarga(fecha)) : '—', !fecha)}
      ${fila('Horario', b.horas?.length ? rangos(b.horas) : '—', !b.horas?.length)}
      ${fila('Consultorio', consultorio ? esc(consNombre(consultorio)) + (elegidoSolo ? ' <span class="ayuda">(el primero libre)</span>' : '') : '—', !consultorio || ocupado.length)}
      ${modo === 'fijo' && fecha ? fila(`Semanas de ${MESES[Number(fecha.slice(5, 7)) - 1]}`, semanas.map((d) => (sinCobro.has(d) ? `<s>${fechaCorta(d)}</s> <span class="ayuda">(${esc(sinCobro.get(d))}: no viene ni paga)</span>` : fechaCorta(d))).join(', ')) : ''}
      ${detalle ? fila('Valor hora', `${detalle} = ${pesos(semanal)}${modo === 'fijo' ? ' por semana' : ''}`) : ''}
      ${aPagar ? fila(modo === 'fijo' ? `Total ${MESES[Number(fecha.slice(5, 7)) - 1]}` : 'Total', pesos(aPagar)) : ''}
      ${aPagar ? fila('Pago', pagado >= aPagar ? `<span class="pill pill-ok">Pagó todo</span> · ${esc(MEDIO[resumen.medio] || resumen.medio)}` : pagado ? `Pagó ${pesos(pagado)} · falta ${pesos(aPagar - pagado)}` : '<span class="pill pill-alerta">Sin pagar</span>') : ''}
      ${hasta ? fila('Tiene que pagar hasta', fechaCorta(hasta)) : ''}`;
    if (ocupado.length) {
      const quienes = [...new Set(ocupado.map((f) => f.nombre || 'bloqueado'))].map(esc).join(', ');
      html += `<p class="aviso aviso-error chico">⚠ ${esc(consNombre(consultorio))} está ocupado (${quienes}${modo === 'fijo' ? `, ${[...new Set(ocupado.map((f) => fechaCorta(f.fecha)))].join(', ')}` : ''}).${libresTxt ? ` Libres en ese horario: ${libresTxt}. Escribí por ejemplo "consultorio ${numerosDe(libres.find((c) => c.id !== consultorio))}".` : ''}</p>`;
    }
    for (const a of avisos) html += `<p class="aviso aviso-error chico">⚠ ${esc(a)}</p>`;
    if (faltan.length) html += `<p class="aviso aviso-info chico">Me falta ${faltan.join(', ')}. Escribilo acá abajo y lo sumo.</p>`;
    html += `<div class="ci-botones">
        <button class="btn btn-acento" data-ci="guardar" ${resumen.listo ? '' : 'disabled'}>${modo === 'fijo' ? 'Guardar horario fijo' : 'Guardar reserva'}</button>
        <button class="btn btn-borde" data-ci="form">Abrir en el formulario</button>
        <button class="btn btn-borde" data-ci="cancelar">Cancelar</button></div></div>`;
    resp.querySelectorAll('.ci-bot').forEach((n) => n.querySelector('.ci-card') && n.remove()); // queda solo el resumen al día
    burbuja('bot', html);
    const card = resp.lastElementChild;
    card.querySelector('[data-ci="guardar"]').onclick = (e) => guardar(e.currentTarget);
    card.querySelector('[data-ci="cancelar"]').onclick = () => limpiar('Listo, no guardé nada.');
    card.querySelector('[data-ci="form"]').onclick = () => {
      const r = resumen, horas = borrador.horas || [];
      limpiar('Te lo abrí en el formulario para que lo termines ahí.');
      abrirFormulario({ consultorio: r.consultorio, fecha: r.fecha, horas, modo: r.modo,
        datos: { nombre: r.nombre, whatsapp: r.whatsapp, pagado: r.pagado, medio: r.medio, hasta: r.hasta, sacadas: r.modo === 'fijo' && r.fecha ? semanasDe(r.fecha).filter((d) => !r.semanas.includes(d)) : [] } });
    };
  }
  const numerosDe = (c) => (c ? (c.nombre.match(/\d+/) || [''])[0] : '');

  async function guardar(btn) {
    const r = resumen, b = borrador;
    btn.disabled = true; btn.textContent = 'Guardando…';
    const aparte = async (fn, p) => { try { await llamar(fn, p); } catch (err) { toast(`Se guardó, pero falló ${fn}: ${dep.mensajeError(err)}`); } };
    try {
      if (r.modo === 'fijo') {
        const id = await llamar('cargar_fijo', { p_nombre: r.nombre, p_whatsapp: r.whatsapp, p_consultorio: r.consultorio, p_dia: dep.diaSemana(r.fecha), p_horas: b.horas, p_desde: r.fecha });
        for (const d of semanasDe(r.fecha).filter((x) => !r.semanas.includes(x))) await aparte('liberar_fijo_fecha', { p_fijo_id: id, p_fecha: d, p_motivo: 'No reservó esa semana' });
        if (r.hasta) await aparte('fijo_pagar_hasta', { p_fijo_id: id, p_fecha: r.hasta });
        if (r.pagado) await llamar('registrar_pago', { p_monto: r.pagado, p_medio: r.medio, p_fijo_id: id, p_periodo: r.fecha.slice(0, 7) });
      } else {
        await llamar('cargar_reserva', { p_nombre: r.nombre, p_whatsapp: r.whatsapp, p_consultorio: r.consultorio, p_fecha: r.fecha, p_horas: b.horas, p_monto_pagado: r.pagado, p_medio: r.medio });
      }
      const listo = `✓ Guardado: ${esc(r.nombre.split(' ')[0])}, ${r.modo === 'fijo' ? 'fijo de los ' + DIAS[dep.diaSemana(r.fecha)].toLowerCase() : fechaCorta(r.fecha)}, ${rangos(b.horas)}, ${esc(consNombre(r.consultorio))}.`;
      const siguiente = cola.shift(), quedan = [...cola];
      limpiar(listo, true);
      await alGuardar(r.fecha);
      if (siguiente) {
        cola = quedan; borrador = { ...siguiente, whatsapp: siguiente.whatsapp || r.whatsapp };
        burbuja('bot', '<p class="ayuda">Ahora el siguiente horario:</p>');
        await armar();
      }
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Guardar';
      burbuja('bot', `<p class="aviso aviso-error chico">No se pudo guardar: ${esc(dep.mensajeError(err))}</p>`);
    }
  }
  function limpiar(msg, ok) {
    borrador = null; resumen = null; cola = []; resp.innerHTML = '';
    if (msg) burbuja('bot', `<p class="${ok ? 'ci-ok' : 'ayuda'}">${msg}</p>`);
  }
  async function enviar() {
    const texto = txt.value.trim();
    if (!texto) return;
    txt.value = '';
    if (!borrador) resp.innerHTML = '';
    burbuja('yo', esc(texto));
    const ctx = { hoy: dep.hoyAR(), profesionales: st.profesionales, consultorios: st.consultorios, apertura: Number(st.cfg.hora_apertura || 8) };
    $('#ci-ir').disabled = true;
    const varios = !borrador ? partirPorDias(texto, ctx) : null;
    if (varios) {
      $('#ci-ir').disabled = false;
      [borrador, ...cola] = varios;
      burbuja('bot', `<p class="ayuda">Son ${varios.length} horarios. Te muestro el primero; cuando lo guardes sigo con el otro.</p>`);
      try { await armar(); } catch (err) { burbuja('bot', `<p class="aviso aviso-error chico">${esc(dep.mensajeError(err))}</p>`); }
      return;
    }
    const nuevo = await entender(sb, texto, borrador, ctx).finally(() => { $('#ci-ir').disabled = false; });
    // Otra persona con día u horario: es una reserva nueva, no una corrección
    const esOtra = borrador && nuevo.nombre && nuevo.nombre !== borrador.nombre && (nuevo.fecha || nuevo.horas);
    if (esOtra) resp.querySelectorAll('.ci-msg').forEach((n, i, todos) => i < todos.length - 1 && n.remove());
    borrador = borrador && !esOtra ? sumarAlBorrador(borrador, nuevo) : nuevo;
    try { await armar(); } catch (err) { burbuja('bot', `<p class="aviso aviso-error chico">${esc(dep.mensajeError(err))}</p>`); }
  }
  $('#ci-ir').onclick = enviar;
  txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } });
  caja.querySelectorAll('[data-ej]').forEach((b) => (b.onclick = () => { txt.value = b.dataset.ej; txt.focus(); }));
}
