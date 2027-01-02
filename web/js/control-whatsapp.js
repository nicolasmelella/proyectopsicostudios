// "Supervisor de horas" (DEMO), en la Agenda y en Pendientes → Controles. Dos objetivos: que lo pedido por WhatsApp
// quede agendado, y que lo confirmado por chat se vea en el calendario (y nadie le dé ese lugar a otra persona).
// A los profesionales los atiende una persona. Esto solo revisa y avisa: no escribe mensajes ni cambia reservas.
// En el sistema real, un agente lee las charlas y arma cada acuerdo; la comparación la hace este código, sin IA.

const ORDEN = ['pisa', 'falta', 'distinta', 'sigue'];

// Cada acuerdo: { id, profesional_id, nombre, tipo: 'reserva' | 'mueve' | 'cancela' | 'fijo', fecha, horas, consultorio_id (o null), antes: { fecha, horas } }
// Los fijos traen además "fechas": las próximas semanas a mirar. Se revisan una por una y queda el peor resultado; "dias" guarda todas.
// cargados: turnos del sistema, uno por día: { profesional_id, nombre, fecha, horas, consultorio_id, fijo }
export function revisarAcuerdos({ acuerdos, ...resto }) {
  const r = revisarDias({ ...resto, acuerdos: acuerdos.flatMap((a) => (a.tipo === 'fijo' ? a.fechas.map((fecha) => ({ ...a, fecha, desde: a.fecha })) : [a])) });
  return [...new Set(r.map((x) => x.id))].map((id) => {
    const dias = r.filter((x) => x.id === id), x = dias[0];
    if (x.tipo !== 'fijo') return { ...x, dias };
    const bien = dias.find((y) => y.estado === 'ok');   // con una semana cubierta, el fijo ya está cargado
    if (bien) return { ...bien, dias: [bien] };
    const peor = ORDEN.map((e) => dias.find((y) => y.estado === e)).find(Boolean);
    return { ...peor, libres: resto.consultorios.filter((c) => dias.every((y) => y.libres.includes(c))), dias };
  });
}
function revisarDias({ acuerdos, cargados, consultorios, hoy }) {
  const pisan = (a, b) => a.some((h) => b.includes(h));
  const cubre = (t, x) => t.fecha === x.fecha && x.horas.every((h) => t.horas.includes(h));
  const mismoLugar = (t, x) => !x.consultorio_id || t.consultorio_id === x.consultorio_id;
  return acuerdos.filter((a) => a.fecha >= hoy || (a.antes && a.antes.fecha >= hoy)).map((a) => {
    const suyos = cargados.filter((t) => t.profesional_id === a.profesional_id && (a.tipo !== 'fijo' || t.fijo));
    const en = (x) => suyos.find((t) => t.fecha === x.fecha && pisan(t.horas, x.horas));
    if (a.tipo === 'cancela') { const t = en(a); return { ...a, estado: t ? 'sigue' : 'ok', turno: t }; }
    const ocupan = (c) => cargados.find((t) => t.profesional_id !== a.profesional_id && t.fecha === a.fecha && t.consultorio_id === c && pisan(t.horas, a.horas));
    const libres = consultorios.filter((c) => !cargados.some((t) => t.fecha === a.fecha && t.consultorio_id === c && pisan(t.horas, a.horas)));
    if (suyos.some((t) => cubre(t, a) && mismoLugar(t, a))) {
      // Se movió: el turno nuevo está, pero ¿quedó también el viejo?
      const viejo = a.tipo === 'mueve' && a.antes && suyos.find((t) => t.fecha === a.antes.fecha && pisan(t.horas, a.antes.horas) && !(cubre(t, a) && mismoLugar(t, a)));
      return viejo ? { ...a, estado: 'sigue', turno: viejo } : { ...a, estado: 'ok', turno: suyos.find((t) => cubre(t, a) && mismoLugar(t, a)) };
    }
    const otro = a.consultorio_id ? ocupan(a.consultorio_id) : null;
    if (otro) return { ...a, estado: 'pisa', turno: otro, libres };
    if (!a.consultorio_id && !libres.length) return { ...a, estado: 'pisa', turno: null, libres };
    // Dos personas a las que se les prometió lo mismo, aunque ninguna esté cargada
    const doble = a.consultorio_id && acuerdos.find((b) => b.id !== a.id && b.tipo !== 'cancela' && b.profesional_id !== a.profesional_id
      && b.fecha === a.fecha && b.consultorio_id === a.consultorio_id && pisan(b.horas, a.horas));
    if (doble) return { ...a, estado: 'pisa', turno: doble, prometido: true, libres };
    const parecido = suyos.find((t) => t.fecha === a.fecha);
    return parecido ? { ...a, estado: 'distinta', turno: parecido, libres } : { ...a, estado: 'falta', libres };
  });
}

// Lo que va al calendario. filas: horas confirmadas por chat que todavía no están cargadas (ocupan el lugar, tipo 'whatsapp').
// marcas: 'fecha|consultorio|hora' → { clase: 'ok' | 'choca' | 'sigue' | 'distinta', x } sobre turnos que ya están.
export function enCalendario(lista, salon = 6) {
  const filas = new Map(), marcas = new Map();
  const marcar = (t, horas, clase, x) => t.horas.filter((h) => !horas || horas.includes(h)).forEach((h) => marcas.set([t.fecha, t.consultorio_id, h].join('|'), { clase, x }));
  for (const x of lista) for (const d of x.dias) {
    if (d.estado === 'ok') { if (d.turno && d.tipo !== 'cancela') marcar(d.turno, null, 'ok', x); continue; }
    if (d.estado === 'sigue' || d.estado === 'distinta') { marcar(d.turno, null, d.estado, x); continue; }
    if (d.estado === 'pisa' && !d.prometido) { if (d.turno) marcar(d.turno, d.horas, 'choca', x); continue; }
    const tomado = (c) => d.horas.some((h) => filas.has([d.fecha, c, h].join('|')));
    const libres = x.tipo === 'fijo' && x.libres.length ? x.libres : d.libres;
    const c = d.consultorio_id || [...libres].sort((p, q) => (p === salon) - (q === salon)).find((y) => !tomado(y));
    if (!c) continue;
    for (const h of d.horas) {
      const k = [d.fecha, c, h].join('|'), ya = filas.get(k);
      if (ya) { ya.acuerdos.push(x.id); ya.nombre += ` y ${d.nombre}`; ya.choca = true; }
      else filas.set(k, { tipo: 'whatsapp', fecha: d.fecha, consultorio_id: c, hora: h, nombre: d.nombre, acuerdos: [x.id] });
    }
  }
  return { filas: [...filas.values()], marcas };
}

const PILL = { pisa: ['pill-error', 'Se pisa con otra'], falta: ['pill-alerta', 'No está cargada'], distinta: ['pill-alerta', 'Cargada distinto'], sigue: ['pill-alerta', 'Quedó cargada de más'] };

export function crearControlWhatsapp({ $, $$, esc, rangos, fechaLarga, diaSemana, sumarDias, hoyAR, sb, st, errorEn, waLink, primerNombre, abrirReserva, irA, verDia, DIAS, abrirModal, cerrarModal, alCambiar }) {
  const nombreC = (id) => st.consultorios.find((c) => c.id === id)?.nombre || 'Consultorio a elegir';
  const cuando = (x) => (x.tipo === 'fijo' ? `Todos los ${DIAS[diaSemana(x.fecha)].toLowerCase()} · ${rangos(x.horas)}, desde el ${fechaLarga(x.desde).toLowerCase()}` : `${fechaLarga(x.fecha)} · ${rangos(x.horas)}`);

  async function revisar() {
    const hoy = hoyAR();
    const [a, r, f, e, b] = await Promise.all([
      sb.from('acuerdos_whatsapp').select('*'),
      sb.from('reservas').select('*, profesionales(nombre, whatsapp)').gte('fecha', hoy).in('estado', ['pendiente', 'confirmada']),
      sb.from('fijos').select('*, profesionales(nombre, whatsapp)').in('estado', ['activo', 'solicitud']),
      sb.from('fijo_excepciones').select('fijo_id, fecha').gte('fecha', hoy),
      sb.from('bloqueos').select('*').gte('fecha', hoy),
    ]);
    const error = [a, r, f, e, b].find((x) => x.error)?.error;
    if (error) throw error;
    const acuerdos = a.data.filter((x) => !x.visto).map((x) => { if (x.tipo !== 'fijo') return x;
      let d = x.fecha; while (d < hoy) d = sumarDias(d, 7);
      return { ...x, fechas: [0, 7, 14, 21].map((n) => sumarDias(d, n)) }; });
    const turno = (x, fecha) => ({ profesional_id: x.profesional_id, nombre: x.profesionales?.nombre, consultorio_id: x.consultorio_id, horas: x.horas, fecha });
    const cargados = r.data.map((x) => turno(x, x.fecha));
    for (const fecha of new Set(acuerdos.flatMap((x) => [x.fecha, x.antes?.fecha, ...(x.fechas || [])]).filter(Boolean))) {
      for (const x of f.data) if (x.dia_semana === diaSemana(fecha) && x.desde <= fecha && (!x.hasta || fecha <= x.hasta) && !e.data.some((y) => y.fijo_id === x.id && y.fecha === fecha)) cargados.push({ ...turno(x, fecha), fijo: true });
    }
    const activos = st.consultorios.filter((c) => c.activo).map((c) => c.id);
    for (const x of b.data) for (const c of x.consultorio_id ? [x.consultorio_id] : activos) {
      cargados.push({ profesional_id: null, nombre: `Bloqueado${x.motivo ? ` (${x.motivo})` : ''}`, consultorio_id: c, fecha: x.fecha, horas: Array.from({ length: x.hora_hasta - x.hora_desde }, (_, i) => x.hora_desde + i) });
    }
    return revisarAcuerdos({ acuerdos, cargados, consultorios: activos, hoy });
  }
  const contar = async () => (await revisar()).filter((x) => x.estado !== 'ok').length;

  async function pintar() {
    const cont = $('#control-wa');
    let lista;
    try { lista = await revisar(); } catch (e) { return errorEn(null, e); }
    const mal = lista.filter((x) => x.estado !== 'ok').sort((x, y) => ORDEN.indexOf(x.estado) - ORDEN.indexOf(y.estado) || x.fecha.localeCompare(y.fecha));
    const bien = lista.filter((x) => x.estado === 'ok');
    cont.innerHTML = `<div class="seccion-titulo"><h2>Supervisor de horas</h2><button type="button" class="btn btn-borde btn-chico" id="cw-revisar">Revisar de nuevo</button></div>
      <p class="aviso aviso-info chico">Demo con charlas inventadas: WhatsApp todavía no está conectado. Compara cada hora pedida por chat con la agenda y avisa. Lo confirmado también se ve en la Agenda, en verde. No responde mensajes ni cambia reservas.</p>
      <div class="kpis"><div class="kpi"><div class="t">Acuerdos revisados</div><div class="v">${lista.length}</div><div class="d">Reservas, cambios y cancelaciones por chat</div></div>
        <div class="kpi"><div class="t">Para resolver</div><div class="v"${mal.length ? ' style="color:var(--error)"' : ''}>${mal.length}</div><div class="d">No coinciden con el sistema</div></div>
        <div class="kpi"><div class="t">Coinciden</div><div class="v">${bien.length}</div><div class="d">Están bien cargados</div></div></div>
      <div class="seccion-titulo"><h2>Para resolver <span class="suave">(${mal.length})</span></h2></div>
      <div class="lista">${mal.map(tarjeta).join('') || '<p class="suave">Todo lo acordado por WhatsApp está bien cargado.</p>'}</div>
      ${bien.length ? `<div class="seccion-titulo"><h2>Coinciden <span class="suave">(${bien.length})</span></h2></div><div class="co-tabla"><table class="tabla"><thead><tr><th>Profesional</th><th>Qué se acordó</th></tr></thead><tbody>
        ${bien.map((x) => `<tr><td><strong>${esc(x.nombre)}</strong></td><td>${x.tipo === 'cancela' ? 'Canceló: ' : ''}${esc(cuando(x))}${x.consultorio_id ? ` · ${esc(nombreC(x.consultorio_id))}` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="suave chico" style="margin-top:12px">Los pagos se controlan en <button type="button" class="lnk" id="cw-pagos" style="border:0;background:none;padding:0;cursor:pointer;text-decoration:underline;color:inherit">Quién pagó</button>.</p>`;
    $('#cw-revisar').onclick = pintar; $('#cw-pagos').onclick = () => irA('quien-pago');
    activar(cont, mal, pintar);
  }

  // Los botones de las tarjetas, en la lista o en la ventana que se abre desde la Agenda
  function activar(raiz, lista, despues) {
    const de = (id) => lista.find((x) => x.id === Number(id));
    $$('[data-cw-cargar]', raiz).forEach((el) => (el.onclick = () => {
      const x = de(el.dataset.cwCargar), p = st.profesionales.find((y) => y.id === x.profesional_id);
      abrirReserva({ modo: x.tipo === 'fijo' ? 'fijo' : 'horas', fecha: x.dias[0].fecha, horas: x.horas, consultorio: Number(el.dataset.cons) || x.libres[0], datos: { nombre: x.nombre, whatsapp: p?.whatsapp } });
    }));
    $$('[data-cw-dia]', raiz).forEach((el) => (el.onclick = () => { cerrarModal(); verDia(el.dataset.cwDia); }));
    $$('[data-cw-visto]', raiz).forEach((el) => (el.onclick = async () => { await sb.from('acuerdos_whatsapp').update({ visto: true }).eq('id', Number(el.dataset.cwVisto)); despues(); }));
  }
  // Desde la Agenda: qué se habló y qué hacer
  async function abrir(ids) {
    const lista = (await revisar()).filter((x) => ids.includes(x.id) && x.estado !== 'ok');
    abrirModal(`<h2 id="modal-titulo">Lo que se habló por WhatsApp</h2><div class="lista">${lista.map(tarjeta).join('') || '<p>Ya está resuelto.</p>'}</div>`);
    activar($('#modal-cuerpo'), lista, () => { cerrarModal(); alCambiar(); });
  }
  const calendario = async () => { const lista = await revisar(); return { ...enCalendario(lista), mal: lista.filter((x) => x.estado !== 'ok').sort((x, y) => ORDEN.indexOf(x.estado) - ORDEN.indexOf(y.estado) || x.fecha.localeCompare(y.fecha)).map((x) => ({ ...x, titulo: PILL[x.estado][1], cuando: cuando(x) })) }; };

  function tarjeta(x) {
    const [clase, titulo] = PILL[x.estado], t = x.turno, p = st.profesionales.find((y) => y.id === x.profesional_id);
    const libre = x.libres?.find((c) => c !== 6) ?? x.libres?.[0];   // el Salón, solo si no queda otro
    const sistema = {
      pisa: () => (!t ? 'No queda ningún consultorio libre a esa hora.' : `${x.prometido ? 'También se le prometió a' : 'Ese lugar lo tiene'} <strong>${esc(t.nombre)}</strong>, ${x.tipo === 'fijo' ? `el ${esc(fechaLarga(t.fecha).toLowerCase())} ` : ''}${esc(rangos(t.horas))}.${libre ? ` A esa hora está libre el ${esc(nombreC(libre))}.` : ''}`),
      falta: () => (x.tipo === 'fijo' ? 'No tiene ese horario fijo cargado.' : 'No hay nada cargado a su nombre ese día.'),
      distinta: () => `Está cargada ${esc(rangos(t.horas))} en el ${esc(nombreC(t.consultorio_id))}.`,
      sigue: () => `Sigue ocupando ${esc(cuando(t))} en el ${esc(nombreC(t.consultorio_id))}.`,
    }[x.estado]();
    const texto = x.estado === 'pisa' ? `Hola ${primerNombre(x.nombre)}! Te escribimos de Psico Studios por ${x.tipo === 'fijo' ? `los ${DIAS[diaSemana(x.fecha)].toLowerCase()}` : `el ${fechaLarga(x.fecha).toLowerCase()}`} de ${rangos(x.horas)}. `
      + (libre ? `El ${nombreC(x.consultorio_id)} ya estaba tomado a esa hora, pero tenemos libre el ${nombreC(libre)}. ¿Te sirve?` : 'Ese horario ya estaba tomado. ¿Te sirve otro?')
      : `Hola ${primerNombre(x.nombre)}! Te escribimos de Psico Studios por ${x.tipo === 'fijo' ? `los ${DIAS[diaSemana(x.fecha)].toLowerCase()}` : `el ${fechaLarga(x.fecha).toLowerCase()}`} de ${rangos(x.horas)}.`;
    const cargar = x.estado === 'falta' ? x.consultorio_id || libre : null;
    return `<div class="item"><h3>${esc(x.nombre)}</h3><span class="pill ${clase}">${titulo}</span>
      <p style="margin:.7em 0 0"><span class="suave chico">Por WhatsApp</span><br>${x.tipo === 'cancela' ? 'Canceló: ' : x.tipo === 'mueve' ? 'Se movió al: ' : x.tipo === 'fijo' ? 'Pidió fijo: ' : ''}<strong>${esc(cuando(x))}</strong>${x.consultorio_id && x.tipo !== 'cancela' ? ` · ${esc(nombreC(x.consultorio_id))}` : ''}</p>
      <p style="margin:.5em 0 0"><span class="suave chico">En el sistema</span><br>${sistema}</p>
      <details class="cw-charla"><summary>Ver la charla</summary>${x.charla.map(([quien, txt]) => `<p class="${quien === 'equipo' ? 'eq' : ''}"><small>${quien === 'equipo' ? 'Equipo' : esc(primerNombre(x.nombre))}</small><br>${esc(txt)}</p>`).join('')}</details>
      <div class="acciones">${cargar ? `<button type="button" class="btn btn-acento btn-chico" data-cw-cargar="${x.id}" data-cons="${cargar}">${x.tipo === 'fijo' ? 'Cargar fijo' : 'Cargar reserva'}</button>` : `<button type="button" class="btn btn-borde btn-chico" data-cw-dia="${(t || x).fecha}">Ver el día</button>`}
        ${p?.whatsapp ? `<a class="btn btn-wa btn-chico" target="_blank" rel="noopener" href="${esc(waLink(p.whatsapp, texto))}">WhatsApp</a>` : ''}
        <button type="button" class="btn btn-borde btn-chico" data-cw-visto="${x.id}">Está bien así</button></div></div>`;
  }
  return { pintar, contar, abrir, calendario };
}
