// Panel → Pendientes → Controles (DEMO): de lo que se usó en la semana, qué quedó sin pagar. Son cuentas, no IA.
// Avisa, no cancela ni escribe a nadie.
import { compensarFijos } from './quien-pago.js';

// cuentas: Map periodo → fijos_del_mes de ese período. Devuelve las alarmas por profesional y lo que arrastra de antes.
export function revisarSemana({ reservas, pagos, fijos, excepciones, cuentas, desde, hasta, hoy, limiteFijo = 10, diaSemana, sumarDias }) {
  const pagado = new Map();
  for (const p of pagos) if (!p.anulado && p.reserva_id) pagado.set(p.reserva_id, (pagado.get(p.reserva_id) || 0) + p.monto);
  const r = { usados: 0, pagos: 0, aTiempo: 0, alarmas: [], antes: [] };
  const anotar = (lista, x, item) => {
    let g = lista.find((y) => y.id === x.profesional_id);
    if (!g) lista.push(g = { id: x.profesional_id, nombre: x.profesionales?.nombre || '—', whatsapp: x.profesionales?.whatsapp, falta: 0, items: [] });
    // El mes de un fijo se debe una sola vez, aunque haya venido varios días
    if (item.tipo === 'fijo' && g.items.some((y) => y.tipo === 'fijo' && y.id === item.id && y.periodo === item.periodo)) return;
    g.items.push(item); g.falta += item.falta;
  };
  for (const x of reservas) {
    if (x.origen === 'excel' || !['pendiente', 'confirmada'].includes(x.estado) || x.fecha >= hoy || x.fecha > hasta) continue;
    const falta = Math.max(0, x.precio_total - (pagado.get(x.id) || 0));
    const item = { tipo: 'reserva', id: x.id, fecha: x.fecha, horas: x.horas, consultorio: x.consultorios?.nombre, falta };
    if (x.fecha < desde) { if (falta) anotar(r.antes, x, item); continue; }
    r.usados++;
    if (falta) anotar(r.alarmas, x, item); else r.pagos++;
  }
  const faltaDe = new Map([...cuentas].map(([p, c]) => [p, compensarFijos(fijos, c)]));
  for (let d = desde; d <= hasta && d < hoy; d = sumarDias(d, 1)) for (const f of fijos) {
    if (f.dia_semana !== diaSemana(d) || f.desde > d || (f.hasta && f.hasta < d) || excepciones.some((e) => e.fijo_id === f.id && e.fecha === d)) continue;
    const periodo = d.slice(0, 7), falta = faltaDe.get(periodo)?.get(f.id) || 0;
    r.usados++;
    if (!falta) r.pagos++;
    else if (hoy <= (f.pagar_hasta || `${periodo}-${String(limiteFijo).padStart(2, '0')}`)) r.aTiempo++;
    else anotar(r.alarmas, f, { tipo: 'fijo', id: f.id, periodo, dia: f.dia_semana, horas: f.horas, consultorio: f.consultorios?.nombre, falta });
  }
  r.alarmas.sort((a, b) => b.falta - a.falta); r.antes.sort((a, b) => b.falta - a.falta);
  return r;
}

export function crearControlSemanal({ $, $$, esc, pesos, rangos, fechaLarga, fechaCorta, DIAS, diaSemana, sumarDias, hoyAR, sb, st, errorEn, waLink, primerNombre, leerTodo, cobrarReserva, verFijo }) {
  const SEMANAS_ATRAS = 8;   // hasta dónde busca lo que quedó sin pagar de antes
  const ultima = () => { const h = hoyAR(); return sumarDias(h, -(diaSemana(h) - 1) - 7); };   // lunes de la última semana completa
  let sel = null;

  async function revisar(desde) {
    const hasta = sumarDias(desde, 6), meses = [...new Set([desde.slice(0, 7), hasta.slice(0, 7)])];
    const [r, f, e, pagos, ...c] = await Promise.all([
      sb.from('reservas').select('*, profesionales(nombre, whatsapp), consultorios(nombre)').gte('fecha', sumarDias(desde, -7 * SEMANAS_ATRAS)).lte('fecha', hasta).in('estado', ['pendiente', 'confirmada']),
      sb.from('fijos').select('*, profesionales(nombre, whatsapp), consultorios(nombre)').eq('estado', 'activo'),
      sb.from('fijo_excepciones').select('fijo_id, fecha').gte('fecha', desde).lte('fecha', hasta),
      leerTodo('pagos', 'id, reserva_id, monto, anulado'), ...meses.map((m) => sb.rpc('fijos_del_mes', { p_periodo: m })),
    ]);
    const error = [r, f, e, ...c].find((x) => x.error)?.error;
    if (error) throw error;
    return revisarSemana({ reservas: r.data, fijos: f.data, excepciones: e.data, pagos, cuentas: new Map(meses.map((m, i) => [m, c[i].data || []])), desde, hasta, hoy: hoyAR(),
      limiteFijo: Number(st.cfg.dia_limite_pago_fijo || 10), diaSemana, sumarDias });
  }

  async function pintar() {
    const cont = $('#control-semana'), desde = sel || ultima(), hasta = sumarDias(desde, 6);
    let d;
    try { d = await revisar(desde); } catch (e) { return errorEn(null, e); }
    const falta = d.alarmas.reduce((t, g) => t + g.falta, 0);
    const que = (x) => (x.tipo === 'fijo' ? `Fijo · ${DIAS[x.dia].toLowerCase()} ${rangos(x.horas)} · mes ${x.periodo.slice(5)}/${x.periodo.slice(0, 4)}` : `${fechaLarga(x.fecha)} · ${rangos(x.horas)}`);
    const mensaje = (g) => `Hola ${primerNombre(g.nombre)}! Te escribimos de Psico Studios. Nos figura sin pagar:\n\n${g.items.map((x) => `• ${que(x)}: ${pesos(x.falta)}`).join('\n')}\n\nTotal: ${pesos(g.falta)}\n\nSi ya lo pagaste, mandanos el comprobante. ¡Gracias!`;
    const tarjetas = (l) => l.map((g) => `<div class="item"><div class="qp-cab"><h3>${esc(g.nombre)}</h3><strong class="qp-monto">${pesos(g.falta)}</strong></div>
      <ul class="qp-items">${g.items.map((x) => `<li><span>${esc(que(x))}<br><small class="suave">${esc(x.consultorio)}</small></span><span class="qp-der"><strong>${pesos(x.falta)}</strong>
        <button type="button" class="btn btn-borde btn-chico" data-cs-${x.tipo}="${x.id}">Registrar pago</button></span></li>`).join('')}</ul>
      <div class="acciones">${g.whatsapp ? `<a class="btn btn-wa btn-chico" target="_blank" rel="noopener" href="${esc(waLink(g.whatsapp, mensaje(g)))}">WhatsApp</a>` : '<span class="suave chico">Sin WhatsApp cargado</span>'}</div></div>`).join('');
    cont.innerHTML = `<div class="seccion-titulo"><h2>Control semanal de pagos</h2>
        <span style="display:flex;gap:8px;align-items:center"><button type="button" class="btn btn-borde btn-chico" id="cs-ant" aria-label="Semana anterior">◀</button>
        <strong>${fechaCorta(desde)} al ${fechaCorta(hasta)}</strong><button type="button" class="btn btn-borde btn-chico" id="cs-sig" aria-label="Semana siguiente"${desde >= ultima() ? ' disabled' : ''}>▶</button></span></div>
      <p class="aviso ${d.alarmas.length ? 'aviso-error' : 'aviso-ok'}">${d.alarmas.length ? `<strong>Alarma: ${d.alarmas.length} ${d.alarmas.length === 1 ? 'profesional usó' : 'profesionales usaron'} el consultorio y no ${d.alarmas.length === 1 ? 'pagó' : 'pagaron'} todo.</strong> Faltan ${pesos(falta)}.`
        : 'Todo lo que se usó esta semana está pago o todavía en fecha.'} De ${d.usados} turnos, ${d.pagos} están pagos${d.aTiempo ? ` y ${d.aTiempo} de fijos todavía están en fecha` : ''}.</p>
      <div class="lista">${tarjetas(d.alarmas)}</div>
      ${d.antes.length ? `<div class="seccion-titulo"><h2>Sin pagar de semanas anteriores <span class="suave">(${d.antes.length})</span></h2></div><div class="lista">${tarjetas(d.antes)}</div>` : ''}`;
    $('#cs-ant').onclick = () => { sel = sumarDias(desde, -7); pintar(); };
    $('#cs-sig').onclick = () => { sel = sumarDias(desde, 7); pintar(); };
    $$('[data-cs-reserva]').forEach((b) => (b.onclick = () => cobrarReserva(Number(b.dataset.csReserva))));
    $$('[data-cs-fijo]').forEach((b) => (b.onclick = () => verFijo(Number(b.dataset.csFijo))));
  }
  const contar = async () => { const d = await revisar(ultima()); return d.alarmas.length + d.antes.length; };
  return { pintar, contar };
}
