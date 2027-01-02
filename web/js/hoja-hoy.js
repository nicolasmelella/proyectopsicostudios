// Panel → Inicio → "Agenda": agendar y ver las reservas. La semana está en hoja-semana.js y la otra hoja, "El negocio", en tablero.js.
import { saludoDe } from './tablero-dibujos.js';
import { FIJO, activarCielo, alCambiarAncho, conGlobo, encabezado, num, quieto, subirNumeros } from './hoja-comun.js';
import { crearSemana } from './hoja-semana.js';

// Lo que dice el supervisor de horas, arriba de todo: qué se habló por WhatsApp y no coincide con la agenda
export function avisoSupervisor(mal, esc) {
  if (!mal.length) return '';
  return `<article class="tb-card hy-todo hy-super"><div class="tb-cab"><h3>Supervisor de horas <b>${mal.length}</b></h3><button class="tb-link" data-super>Ver todo</button></div>
    <p>Se habló por WhatsApp y no coincide con la agenda.</p><div>${mal.slice(0, 3).map((x) => `<button data-acuerdo="${x.id}" class="${x.estado}"><em>${x.titulo}</em><strong>${esc(x.nombre)}</strong>${esc(x.cuando)}</button>`).join('')}</div></article>`;
}
export const MARCA = { ok: '✓ WhatsApp', choca: '⚠ se pisa', sigue: '⚠ canceló', distinta: '⚠ distinta' };
// Junta las horas seguidas del mismo turno y deja los que todavía no terminaron
export function turnosDe(filas, hoy, hora) {
  const g = new Map();
  filas.filter((f) => ['suelta', 'fijo'].includes(f.tipo)).forEach((f) => {
    const k = [f.fecha, f.consultorio_id, f.reserva_id || `f${f.fijo_id}`].join('|');
    if (!g.has(k)) g.set(k, { ...f, horas: [] });
    g.get(k).horas.push(f.hora);
  });
  return [...g.values()].map((t) => ({ ...t, horas: t.horas.sort((a, b) => a - b) }))
    .filter((t) => t.fecha > hoy || t.horas.at(-1) >= hora)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horas[0] - b.horas[0] || a.consultorio_id - b.consultorio_id);
}
// Para cada hora que queda, en qué consultorios hay lugar: [{ h, libres: [id] }]
export function libresDe(filas, fecha, cons, desde, hasta) {
  const oc = new Set(filas.filter((f) => f.fecha === fecha && f.tipo !== 'liberado').map((f) => `${f.consultorio_id}|${f.hora}`));
  return Array.from({ length: Math.max(0, hasta - desde) }, (_, i) => ({ h: desde + i, libres: cons.filter((c) => !oc.has(`${c.id}|${desde + i}`)).map((c) => c.id) }));
}
// Junta horas seguidas: [9,10,11,15] → "de 9 a 12 y de 15 a 16"
export function tramos(horas) {
  const t = [];
  horas.forEach((h) => { const u = t.at(-1); if (u && u[1] === h) u[1] = h + 1; else t.push([h, h + 1]); });
  return t.map(([a, b]) => `de ${a} a ${b}`).join(', ').replace(/, ([^,]*)$/, ' y $1');
}

const SIN_WA = { filas: [], marcas: new Map(), mal: [] };
const ESTADO = { confirmada: ['Confirmada', 'pill-ok'], activo: ['Activo', 'pill-ok'], pendiente: ['Falta pagar', 'pill-alerta'], solicitud: ['Para confirmar', 'pill-alerta'], vencida: ['No pagó', 'pill-alerta'], vencido: ['No pagó', 'pill-alerta'], cancelada: ['Cancelada', 'pill-info'], cancelado: ['Cancelado', 'pill-info'], rechazado: ['Rechazado', 'pill-info'], baja: ['De baja', 'pill-info'] };

export function crearHoy(todo) {
  const { $, $$, esc, pesos, rangos, fechaCorta, fechaLarga, DIAS, DIAS_CORTOS, diaSemana, sumarDias, hoyAR, horaAR, st, llamar, sb, irA, verDia, cobrar, ofrecer, agendar, abrirDetalle, verDeuda, supervisor, errorEn } = todo;
  const pintarSemana = crearSemana(todo);
  let hora = null, filasHoy = [], visto = null, diaVisto = null, vista = 'hoy';
  const selector = () => `<div class="tb-vistas hy-vistas" role="group" aria-label="Qué querés ver">${[['hoy', 'Hoy'], ['esta', 'Esta semana'], ['proxima', 'Próxima semana']].map(([k, t]) => `<button data-vs="${k}" aria-pressed="${vista === k}">${t}</button>`).join('')}</div><div class="hy-acc"><button class="btn btn-acento hy-agendar">+ Agendar</button><button class="btn btn-borde" data-ac="bloquear">Bloquear horario</button><button class="btn btn-borde" data-ac="sinCobro">Días sin cobro</button><button class="btn btn-borde" data-ac="planilla">Planilla completa</button></div>`;
  const activarSelector = () => { $$('#hoja-hoy [data-ac]').forEach((b) => (b.onclick = () => (b.dataset.ac === 'planilla' ? irA('semana') : todo[b.dataset.ac]())));
    $('#hoja-hoy .hy-agendar').onclick = () => agendar({ fecha: vista === 'proxima' ? sumarDias(hoyAR(), 8 - diaSemana(hoyAR())) : vista === 'hoy' && diaVisto ? diaVisto : hoyAR() }); $$('#hoja-hoy [data-vs]').forEach((b) => (b.onclick = () => { if (vista !== b.dataset.vs) { vista = b.dataset.vs; pintar(); } })); };

  const activarSupervisor = () => { $$('#hoja-hoy [data-acuerdo]').forEach((b) => (b.onclick = () => supervisor.abrir(b.dataset.acuerdo.split(',').map(Number)))); const t = $('#hoja-hoy [data-super]'); if (t) t.onclick = () => irA('controles'); };

  // callado: se actualiza sola, sin avisar ni mover lo que se está mirando
  async function pintar(callado = false) {
    const hoy = hoyAR(), ahora = horaAR(), cont = $('#hoja-hoy'), ab = Number(st.cfg.hora_apertura || 8), ci = Number(st.cfg.hora_cierre || 21);
    if (!visto) cont.innerHTML = '<div class="cargando">Cargando…</div>'; else if (!callado) cont.classList.add('tb-espera');
    const corrido = callado ? $('.hy-scroll')?.scrollLeft : null;
    const pedida = vista, nuevo = visto !== vista, listo = () => { visto = pedida; cont.classList.remove('tb-espera'); cont.classList.toggle('tb-entra', nuevo && !quieto()); };
    if (vista !== 'hoy') {
      try { if (await pintarSemana(cont, { proxima: vista === 'proxima', selector: selector(), sigue: () => vista === pedida, nuevo, pesos })) { listo(); activarSelector(); activarSupervisor(); } }
      catch (err) { cont.classList.remove('tb-espera'); if (!callado) errorEn(null, err); }
      return;
    }
    let S, P, A, K, V, X, W;
    try {
      [S, P, A, K, V, X, W] = await Promise.all([llamar('tablero', { p_desde: hoy, p_hasta: hoy }), llamar('pendientes_cobro', {}), llamar('agenda', { p_desde: hoy, p_hasta: sumarDias(hoy, 7) }),
        sb.from('comprobantes').select('id').eq('estado', 'pendiente').then((x) => x.data || []), llamar('vista_ejecutiva', { p_desde: hoy, p_hasta: hoy }), llamar('profesionales_accion', {}), supervisor?.calendario() || SIN_WA]);
    } catch (err) { cont.classList.remove('tb-espera'); return callado ? null : errorEn(null, err); }
    A = A.concat(W.filas);   // lo confirmado por chat y sin cargar también ocupa lugar
    if (vista !== pedida) return;   // mientras cargaba eligió la semana
    listo();
    const cons = st.consultorios.filter((c) => c.activo), corto = (c) => c.nombre.replace(/^Consultorio\s*/i, 'C'), cerrado = diaSemana(hoy) === 7;
    const deHoy = turnosDe(A.filter((f) => f.fecha === hoy), hoy, 0), sin = deHoy.filter((t) => !t.pagado), pagos = deHoy.length - sin.length;
    const frase = cerrado ? 'Hoy es domingo: cerrado.' : !deHoy.length ? 'Hoy no hay turnos.' : `Hoy hay ${deHoy.length} ${deHoy.length === 1 ? 'turno' : 'turnos'}${sin.length ? `, ${sin.length} sin pagar` : ', todo pagado'}.`;
    filasHoy = A.filter((f) => f.fecha === hoy && !['liberado', 'solicitud', 'whatsapp'].includes(f.tipo));
    const ocupadosA = (h) => new Set(filasHoy.filter((f) => f.hora === h).map((f) => f.consultorio_id)).size;
    const horas = Array.from({ length: ci - ab }, (_, i) => ab + i);
    // los seis próximos días abiertos (hoy incluido, si todavía no cerró)
    const dias = []; for (let d = hoy; dias.length < 6 && d <= sumarDias(hoy, 7); d = sumarDias(d, 1)) if (diaSemana(d) !== 7 && !(d === hoy && ahora >= ci)) dias.push(d);
    const comoDia = (d) => (d === hoy ? 'Hoy' : d === sumarDias(hoy, 1) ? 'Mañana' : `${DIAS_CORTOS[diaSemana(d)]} ${Number(d.slice(8))}`);
    const libresHoy = cerrado ? 0 : libresDe(A, hoy, cons, Math.max(ab, ahora + 1), ci).reduce((s, x) => s + x.libres.length, 0);
    if (!dias.includes(diaVisto)) diaVisto = dias[0];
    const nec = [...P.items].sort((a, b) => (a.tipo === 'fijo') - (b.tipo === 'fijo') || b.falta - a.falta).slice(0, K.length ? 2 : 3);

    cont.innerHTML = `
      ${encabezado({ hora: ahora, arriba: esc(fechaLarga(hoy)), titulo: `${saludoDe(ahora)}${st.yo?.nombre ? `, <br>${esc(st.yo.nombre)}` : ''}`, frase, botones: selector() })}
      <div class="tb-grid">${avisoSupervisor(W.mal, esc)}
        <article class="tb-card hy-todo hy-reservas"><div class="tb-cab"><div><h3>Reservas</h3><p id="hy-frase"></p></div><div class="tb-vistas" id="hy-dias" role="group" aria-label="Qué día">${dias.map((d) => `<button data-d="${d}">${comoDia(d)}</button>`).join('')}</div></div>
          <div id="hy-grilla"></div>
          <div class="tb-aviso"><span id="hy-aquien"></span><button class="tb-negro" id="hy-ofrecer">Ofrecer por WhatsApp</button></div></article>
        <article class="tb-card tb-ancha"><h3>Próximos turnos</h3><div id="hy-prox"></div></article>
        <article class="tb-card tb-tipos tb-necesita"><div class="tb-cab"><h3>Te necesita <b>${P.items.length + K.length}</b></h3><button class="tb-link" id="hy-todos">Ver todo</button></div><div id="hy-nec"></div></article>

        <article class="tb-card tb-principal hy-principal"><h3>Entró hoy</h3><div class="tb-hero" data-sube="${S.cobrado}" data-pesos>${pesos(S.cobrado)}</div>
          <p>${S.cobros_por_persona.length ? S.cobros_por_persona.map((x) => `${esc(x.recibio || 'Sin asignar')} <strong>${pesos(x.monto)}</strong>`).join(' · ') : 'Todavía no se cargó ningún pago.'}</p>
          <div class="hy-tira" role="img" aria-label="Consultorios ocupados hora por hora">${horas.map((h) => { const n = ocupadosA(h); return `<div class="${h === ahora ? 'ya' : ''}" data-h="${h}"><span>${Array.from({ length: cons.length }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><small>${h}</small></div>`; }).join('')}</div>
          <p>Consultorios ocupados, hora por hora</p></article>
        <article class="tb-card tb-kpi"><h3>Turnos de hoy</h3><div class="tb-v" data-sube="${deHoy.length}">${deHoy.length}</div><p>${deHoy.length ? `${pagos} ${pagos === 1 ? 'pagado' : 'pagados'} · ${sin.length} sin pagar` : 'Ninguno'}</p></article>
        <article class="tb-card tb-kpi"><h3>Horas libres hoy</h3><div class="tb-v" data-sube="${libresHoy}">${num(libresHoy)}</div><p>${cerrado ? 'Cerrado' : 'De acá al cierre'}</p></article>
        <button class="tb-card tb-kpi tb-boton" id="hy-cobrar"><h3>Falta cobrar</h3><div class="tb-v" data-sube="${P.total}" data-pesos>${pesos(P.total)}</div><p>${P.items.length} ${P.items.length === 1 ? 'pendiente' : 'pendientes'} · <u>ver quién</u></p></button>
        <button class="tb-card tb-kpi tb-boton" id="hy-comp"><h3>Comprobantes</h3><div class="tb-v" data-sube="${K.length}">${K.length}</div><p>${K.length ? 'Para revisar' : 'Nada para revisar'} · <u>ver pendientes</u></p></button>

        <article class="tb-card tb-espacio"><h3>El espacio, hoy</h3><p>Encendido: ocupado. Mové la hora para ver el día.</p>
          <div id="hy-iso"></div><label class="tb-hora"><output id="hy-hora-t"></output><input type="range" id="hy-hora" min="${ab}" max="${ci - 1}" step="1" aria-label="Hora de hoy"></label></article>
        <article class="tb-card tb-turnos"><h3>Lo último que entró</h3><p>Reservas y fijos nuevos</p><div class="hy-ultimas">${V.ultimas.length ? V.ultimas.slice(0, 6).map((u) => `<div class="tb-persona"><p><strong>${esc(u.nombre || 'Sin nombre')}</strong>${u.tipo === 'fijo' ? `Fijo · ${DIAS[u.dia]}` : esc(fechaLarga(u.fecha))} · ${esc(rangos(u.horas))}</p><span class="pill ${ESTADO[u.estado]?.[1] || 'pill-info'}">${esc(ESTADO[u.estado]?.[0] || u.estado)}</span></div>`).join('') : '<p class="tb-vacio">Todavía no entró ninguna.</p>'}</div></article>
      </div>`;
    activarCielo(cont);
    activarSelector();
    activarSupervisor();
    $('#hy-cobrar').onclick = $('#hy-todos').onclick = () => verDeuda();
    $('#hy-comp').onclick = () => irA('pendientes');
    conGlobo('#hoja-hoy .hy-tira > div', (el) => { const n = ocupadosA(Number(el.dataset.h)); return [[n ? `${n} de ${cons.length}` : 'Todo libre', `a las ${el.dataset.h}:00`]]; });

    // ---- la grilla del día: se ve quién está y, tocando un lugar libre, se agenda
    const grilla = () => {
      const d = diaVisto, desde = d === hoy ? Math.max(ab, ahora + 1) : ab, l = d ? libresDe(A, d, cons, desde, ci) : [], con = l.filter((x) => x.libres.length).map((x) => x.h), total = l.reduce((s, x) => s + x.libres.length, 0);
      const delDia = A.filter((f) => f.fecha === d), mapa = new Map(); delDia.forEach((f) => { const k = `${f.consultorio_id}|${f.hora}`; if (!mapa.has(k) || mapa.get(k).tipo === 'liberado') mapa.set(k, f); });
      const idDe = (f) => f && [f.tipo, f.reserva_id, f.fijo_id, f.bloqueo_id, f.acuerdos].join('|'), nT = turnosDe(delDia, '', 0).length;
      $$('#hy-dias button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === d));
      $('#hy-frase').innerHTML = d ? `${esc(fechaLarga(d))}: <strong>${nT} ${nT === 1 ? 'turno' : 'turnos'}</strong> y ${num(total)} horas libres. Tocá un lugar libre para agendar.` : 'No hay días abiertos cerca.';
      const fila = (c, i) => { let t = `<b style="grid-row:${i + 2}"><span>${esc(c.nombre)}</span><abbr title="${esc(c.nombre)}">${esc(corto(c))}</abbr></b>`;
        for (let k = 0; k < horas.length; k++) {
          const h = horas[k], f = mapa.get(`${c.id}|${h}`), ya = h < desde, pos = (n) => `style="grid-row:${i + 2};grid-column:${k + 2} / span ${n}"`;
          if (!f || f.tipo === 'liberado') { t += ya ? `<i ${pos(1)}></i>` : `<button class="libre" data-c="${c.id}" data-h="${h}" ${pos(1)} aria-label="Agendar ${esc(c.nombre)}, ${h} hs">+</button>`; continue; }
          let n = 1; while (k + n < horas.length && idDe(mapa.get(`${c.id}|${h + n}`)) === idDe(f)) n++;
          if (f.tipo === 'whatsapp') { t += `<button class="t-wa" data-acuerdo="${f.acuerdos}" data-c="${c.id}" data-h="${h}" ${pos(n)}><strong>${esc(f.nombre)}</strong><small>${f.choca ? '⚠ se pisa' : 'sin cargar'}</small></button>`; k += n - 1; continue; }
          const m = Array.from({ length: n }, (_, j) => W.marcas.get(`${d}|${c.id}|${h + j}`)).find(Boolean);
          const turno = ['suelta', 'fijo'].includes(f.tipo), txt = turno ? f.nombre || 'Sin nombre' : f.tipo === 'solicitud' ? `${f.nombre || 'Fijo'}` : f.detalle || f.nombre || 'Bloqueado';
          t += `<button class="t-${turno || f.tipo === 'solicitud' ? f.tipo : 'bloqueo'}" data-c="${c.id}" data-h="${h}" ${pos(n)}><strong>${esc(txt)}</strong>${turno ? (f.pagado ? '' : '<small>falta pagar</small>') : f.tipo === 'solicitud' ? '<small>para confirmar</small>' : ''}${m ? `<small class="wa-${m.clase}">${MARCA[m.clase]}</small>` : ''}</button>`;
          k += n - 1;
        } return t; };
      $('#hy-grilla').innerHTML = d ? `<div class="hy-scroll"><div class="hy-dia" style="--c:${horas.length}"><span></span>${horas.map((h, k) => `<small style="grid-column:${k + 2}" class="${d === hoy && h === ahora ? 'ya' : ''}">${h}</small>`).join('')}${cons.map(fila).join('')}</div></div>
        <div class="tb-ley"><span><i style="background:${FIJO}"></i>Fijo</span><span><i style="background:#c43f78"></i>Flotante</span><span><i class="h-l"></i>Libre</span>${supervisor ? '<span><i class="h-wa"></i>Confirmado por WhatsApp, sin cargar</span>' : ''}</div>` : '';
      $$('#hy-grilla button').forEach((b) => (b.onclick = () => { if (b.dataset.acuerdo) return supervisor.abrir(b.dataset.acuerdo.split(',').map(Number)); const f = mapa.get(`${b.dataset.c}|${b.dataset.h}`); f ? abrirDetalle(f) : agendar({ consultorio: Number(b.dataset.c), fecha: d, horas: [Number(b.dataset.h)] }); }));
      const sc = $('.hy-scroll'); if (sc && d === hoy) sc.scrollLeft = Math.max(0, $('.hy-dia small.ya')?.offsetLeft - 60 || 0);
      // a quién: primero quien suele venir ese día, después quien dejó de venir
      const gente = d ? [...X.candidatos_fijo.filter((x) => x.dia === diaSemana(d)), ...X.inactivos].map((x) => x.nombre).filter((n, i, t) => n && t.indexOf(n) === i).slice(0, 3) : [];
      $('#hy-aquien').innerHTML = gente.length ? `Podés ofrecérselas a <strong>${gente.map(esc).join(', ')}</strong>: suelen venir ese día o hace rato que no vienen.` : 'Mandalo a quien quieras o a un grupo.';
      const b = $('#hy-ofrecer'); b.disabled = !total;
      b.onclick = () => ofrecer({ titulo: 'Ofrecer las horas libres', texto: `¡Hola! En Psico Studios nos quedaron consultorios libres ${d === hoy ? 'hoy' : `el ${fechaLarga(d).toLowerCase()}`} ${tramos(con)} hs. ¿Querés que te guarde uno? Podés reservarlo directo acá: https://reservas.psicostudios.com` });
    };
    $$('#hy-dias button').forEach((b) => (b.onclick = () => { diaVisto = b.dataset.d; grilla(); }));
    grilla();

    // ---- te necesita: primero los turnos que ya pasaron sin pagar, después los fijos; de mayor a menor
    $('#hy-nec').innerHTML = (K.length ? `<div class="tb-nota"><p><strong>${K.length} ${K.length === 1 ? 'comprobante' : 'comprobantes'} para revisar</strong>Subieron la captura de la transferencia</p><button class="tb-negro" data-k>Revisar</button></div>` : '')
      + nec.map((x, i) => `<div class="tb-nota"><p><strong>${esc(x.nombre || 'Sin nombre')} · ${pesos(x.falta)}</strong>${x.tipo === 'fijo' ? `Fijo de los ${DIAS[x.detalle.dia_semana].toLowerCase()} ${esc(rangos(x.detalle.horas))}, este mes` : `${esc(fechaLarga(x.detalle.fecha))} · ${esc(rangos(x.detalle.horas))}`}</p><button class="tb-negro" data-i="${i}">Cobrar</button></div>`).join('')
      || '<p class="tb-vacio">Nada pendiente. 🎉</p>';
    $$('#hy-nec [data-i]').forEach((b) => (b.onclick = () => cobrar(nec[b.dataset.i])));
    if (K.length) $('#hy-nec [data-k]').onclick = () => irA('pendientes');

    // ---- próximos turnos y el espacio
    const ts = turnosDe(A, hoy, horaAR()).slice(0, 6);
    $('#hy-prox').innerHTML = ts.length ? ts.map((t, i) => `<button class="tb-turno" data-i="${i}"><span class="tb-cu"><strong>${t.fecha === hoy ? 'Hoy' : t.fecha === sumarDias(hoy, 1) ? 'Mañana' : `${DIAS_CORTOS[diaSemana(t.fecha)]} ${fechaCorta(t.fecha)}`}</strong>${esc(rangos(t.horas))}</span>
        <span class="tb-qu"><strong>${esc(t.nombre || 'Sin nombre')}</strong>${esc(cons.find((c) => c.id === t.consultorio_id)?.nombre || '')}</span><span class="pill ${t.pagado ? 'pill-ok' : 'pill-alerta'}">${t.pagado ? '✓ Pagado' : 'Falta pagar'}</span></button>`).join('')
      : '<p class="suave">No hay turnos en los próximos 7 días.</p>';
    $$('#hy-prox .tb-turno').forEach((b) => (b.onclick = () => abrirDetalle(ts[b.dataset.i])));
    const sl = $('#hy-hora'); hora ??= Math.min(Number(sl.max), Math.max(Number(sl.min), horaAR())); sl.value = hora;
    const esp = () => { hora = Number(sl.value); espacio(cons, corto, diaSemana(hoy) === 7); };
    sl.oninput = esp; esp();
    if (corrido != null && $('.hy-scroll')) $('.hy-scroll').scrollLeft = corrido;
    if (nuevo) subirNumeros(cont, pesos);
  }

  // ---- los consultorios en 3D: la luz prendida es que está ocupado
  function espacio(cons, corto, cerrado) {
    const A = 78, Z = 20, cols = 3, filas = Math.ceil(cons.length / cols), gap = 24;
    const iso = (x, y, z = 0) => [((x - y) * 0.866).toFixed(1), ((x + y) * 0.5 - z).toFixed(1)].join(',');
    const cara = (c, p) => `<polygon class="${c}" points="${p.map((q) => iso(...q)).join(' ')}"/>`;
    const caja = (x, y, w, l, h, z = 0) => cara('m1', [[x, y, h + z], [x + w, y, h + z], [x + w, y + l, h + z], [x, y + l, h + z]]) + cara('m2', [[x, y + l, h + z], [x + w, y + l, h + z], [x + w, y + l, z], [x, y + l, z]]) + cara('m3', [[x + w, y, h + z], [x + w, y + l, h + z], [x + w, y + l, z], [x + w, y, z]]);
    const en = (c) => filasHoy.find((f) => f.consultorio_id === c.id && f.hora === hora);
    const hastaCuando = (f) => { let h = hora + 1; while (filasHoy.some((g) => g.consultorio_id === f.consultorio_id && g.hora === h && g.reserva_id === f.reserva_id && g.fijo_id === f.fijo_id && g.bloqueo_id === f.bloqueo_id)) h++; return h; };
    const cuartos = cons.map((c, i) => {
      const x = (i % cols) * (A + gap), y = Math.floor(i / cols) * (A + gap), f = en(c);
      return `<g class="cuarto ${f ? 'on' : ''}" tabindex="0" data-i="${i}" aria-label="${esc(c.nombre)}: ${f ? 'ocupado' : 'libre'}">${f ? `<ellipse class="halo" cx="${((x - y) * 0.866).toFixed(1)}" cy="${((x + y + A) * 0.5).toFixed(1)}" rx="${A}" ry="${A * 0.62}"/>` : ''}
        ${cara('piso', [[x, y], [x + A, y], [x + A, y + A], [x, y + A]])}${cara('p1', [[x, y, Z], [x + A, y, Z], [x + A, y], [x, y]])}${cara('p2', [[x, y, Z], [x, y + A, Z], [x, y + A], [x, y]])}
        ${caja(x + 8, y + 24, 13, 32, 11)}${caja(x + 44, y + 12, 16, 16, 11)}
        <text x="${((x + 46 - (y + 54)) * 0.866).toFixed(1)}" y="${((x + y + 100) * 0.5 + 5).toFixed(1)}" text-anchor="middle">${esc(corto(c))}</text></g>`;
    }).join('');
    const ancho = (cols + filas) * (A + gap) * 0.866, izq = -filas * (A + gap) * 0.866;
    $('#hy-iso').innerHTML = `<svg viewBox="${(izq - 6).toFixed(0)} ${-Z - 12} ${(ancho + 12).toFixed(0)} ${((cols + filas) * (A + gap) * 0.5 + Z + 22).toFixed(0)}"><defs><radialGradient id="tb-luz"><stop offset="0" stop-color="#ffc865" stop-opacity=".75"/><stop offset="1" stop-color="#ffc865" stop-opacity="0"/></radialGradient></defs>${cuartos}</svg>`;
    const n = cons.filter(en).length;
    $('#hy-hora-t').textContent = cerrado ? 'Hoy es domingo: cerrado' : `${hora}:00 · ${n ? `${n} de ${cons.length} ocupados` : 'todos libres'}`;
    conGlobo('#hy-iso .cuarto', (el) => { const c = cons[el.dataset.i], f = en(c); return f ? [[c.nombre, ''], [f.nombre || 'Ocupado', `hasta las ${hastaCuando(f)}:00`]] : [[c.nombre, 'libre a esa hora']]; });
  }
  alCambiarAncho($('#hoja-hoy'), () => pintar());
  return { pintar };
}
