// Panel → Pendientes → "Control de WhatsApp" (DEMO): compara lo que se acordó por chat con lo que está cargado.
// A los profesionales los atiende una persona. Esto solo revisa y avisa: no escribe mensajes ni cambia reservas.
// En el sistema real, un agente lee las charlas y arma cada acuerdo; la comparación la hace este código, sin IA.

// Cada acuerdo: { id, profesional_id, nombre, tipo: 'reserva' | 'mueve' | 'cancela', fecha, horas, consultorio_id (o null), antes: { fecha, horas } }
// cargados: turnos del sistema, uno por día: { profesional_id, nombre, fecha, horas, consultorio_id }
export function revisarAcuerdos({ acuerdos, cargados, consultorios, hoy }) {
  const pisan = (a, b) => a.some((h) => b.includes(h));
  const cubre = (t, x) => t.fecha === x.fecha && x.horas.every((h) => t.horas.includes(h));
  const mismoLugar = (t, x) => !x.consultorio_id || t.consultorio_id === x.consultorio_id;
  return acuerdos.filter((a) => a.fecha >= hoy || (a.antes && a.antes.fecha >= hoy)).map((a) => {
    const suyos = cargados.filter((t) => t.profesional_id === a.profesional_id);
    const en = (x) => suyos.find((t) => t.fecha === x.fecha && pisan(t.horas, x.horas));
    if (a.tipo === 'cancela') { const t = en(a); return { ...a, estado: t ? 'sigue' : 'ok', turno: t }; }
    const ocupan = (c) => cargados.find((t) => t.profesional_id !== a.profesional_id && t.fecha === a.fecha && t.consultorio_id === c && pisan(t.horas, a.horas));
    const libres = consultorios.filter((c) => !cargados.some((t) => t.fecha === a.fecha && t.consultorio_id === c && pisan(t.horas, a.horas)));
    if (suyos.some((t) => cubre(t, a) && mismoLugar(t, a))) {
      // Se movió: el turno nuevo está, pero ¿quedó también el viejo?
      const viejo = a.tipo === 'mueve' && a.antes && suyos.find((t) => t.fecha === a.antes.fecha && pisan(t.horas, a.antes.horas) && !(cubre(t, a) && mismoLugar(t, a)));
      return viejo ? { ...a, estado: 'sigue', turno: viejo } : { ...a, estado: 'ok' };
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

const ORDEN = ['pisa', 'falta', 'distinta', 'sigue'];
const PILL = { pisa: ['pill-error', 'Se pisa con otra'], falta: ['pill-alerta', 'No está cargada'], distinta: ['pill-alerta', 'Cargada distinto'], sigue: ['pill-alerta', 'Quedó cargada de más'] };

export function crearControlWhatsapp({ $, $$, esc, rangos, fechaLarga, diaSemana, sumarDias, hoyAR, sb, st, errorEn, waLink, primerNombre, abrirReserva, irA, verDia }) {
  const nombreC = (id) => st.consultorios.find((c) => c.id === id)?.nombre || 'Consultorio a elegir';
  const cuando = (x) => `${fechaLarga(x.fecha)} · ${rangos(x.horas)}`;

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
    const turno = (x, fecha) => ({ profesional_id: x.profesional_id, nombre: x.profesionales?.nombre, consultorio_id: x.consultorio_id, horas: x.horas, fecha });
    const cargados = r.data.map((x) => turno(x, x.fecha));
    for (const fecha of new Set(a.data.flatMap((x) => [x.fecha, x.antes?.fecha]).filter(Boolean))) {
      for (const x of f.data) if (x.dia_semana === diaSemana(fecha) && x.desde <= fecha && (!x.hasta || fecha <= x.hasta) && !e.data.some((y) => y.fijo_id === x.id && y.fecha === fecha)) cargados.push(turno(x, fecha));
    }
    const activos = st.consultorios.filter((c) => c.activo).map((c) => c.id);
    for (const x of b.data) for (const c of x.consultorio_id ? [x.consultorio_id] : activos) {
      cargados.push({ profesional_id: null, nombre: `Bloqueado${x.motivo ? ` (${x.motivo})` : ''}`, consultorio_id: c, fecha: x.fecha, horas: Array.from({ length: x.hora_hasta - x.hora_desde }, (_, i) => x.hora_desde + i) });
    }
    return revisarAcuerdos({ acuerdos: a.data.filter((x) => !x.visto), cargados, consultorios: activos, hoy });
  }
  const contar = async () => (await revisar()).filter((x) => x.estado !== 'ok').length;

  async function pintar() {
    const cont = $('#control-wa');
    let lista;
    try { lista = await revisar(); } catch (e) { return errorEn(null, e); }
    const mal = lista.filter((x) => x.estado !== 'ok').sort((x, y) => ORDEN.indexOf(x.estado) - ORDEN.indexOf(y.estado) || x.fecha.localeCompare(y.fecha));
    const bien = lista.filter((x) => x.estado === 'ok');
    cont.innerHTML = `<div class="seccion-titulo"><h2>Control de WhatsApp</h2><button type="button" class="btn btn-borde btn-chico" id="cw-revisar">Revisar de nuevo</button></div>
      <p class="aviso aviso-info chico">Demo con charlas inventadas: WhatsApp todavía no está conectado. La idea es que un agente las lea una vez por día y avise acá. No responde mensajes ni cambia reservas.</p>
      <div class="kpis"><div class="kpi"><div class="t">Acuerdos revisados</div><div class="v">${lista.length}</div><div class="d">Reservas, cambios y cancelaciones por chat</div></div>
        <div class="kpi"><div class="t">Para resolver</div><div class="v"${mal.length ? ' style="color:var(--error)"' : ''}>${mal.length}</div><div class="d">No coinciden con el sistema</div></div>
        <div class="kpi"><div class="t">Coinciden</div><div class="v">${bien.length}</div><div class="d">Están bien cargados</div></div></div>
      <div class="seccion-titulo"><h2>Para resolver <span class="suave">(${mal.length})</span></h2></div>
      <div class="lista">${mal.map(tarjeta).join('') || '<p class="suave">Todo lo acordado por WhatsApp está bien cargado.</p>'}</div>
      ${bien.length ? `<div class="seccion-titulo"><h2>Coinciden <span class="suave">(${bien.length})</span></h2></div><div class="co-tabla"><table class="tabla"><thead><tr><th>Profesional</th><th>Qué se acordó</th></tr></thead><tbody>
        ${bien.map((x) => `<tr><td><strong>${esc(x.nombre)}</strong></td><td>${x.tipo === 'cancela' ? 'Canceló: ' : ''}${esc(cuando(x))}${x.consultorio_id ? ` · ${esc(nombreC(x.consultorio_id))}` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="suave chico" style="margin-top:12px">Los pagos se controlan en <button type="button" class="lnk" id="cw-pagos" style="border:0;background:none;padding:0;cursor:pointer;text-decoration:underline;color:inherit">Quién pagó</button>.</p>`;
    $('#cw-revisar').onclick = pintar; $('#cw-pagos').onclick = () => irA('quien-pago');
    const de = (id) => mal.find((x) => x.id === Number(id));
    $$('[data-cw-cargar]').forEach((el) => (el.onclick = () => {
      const x = de(el.dataset.cwCargar), p = st.profesionales.find((y) => y.id === x.profesional_id);
      abrirReserva({ fecha: x.fecha, horas: x.horas, consultorio: Number(el.dataset.cons) || x.libres[0], datos: { nombre: x.nombre, whatsapp: p?.whatsapp } });
    }));
    $$('[data-cw-dia]').forEach((el) => (el.onclick = () => verDia(el.dataset.cwDia)));
    $$('[data-cw-visto]').forEach((el) => (el.onclick = async () => { await sb.from('acuerdos_whatsapp').update({ visto: true }).eq('id', Number(el.dataset.cwVisto)); pintar(); }));
  }

  function tarjeta(x) {
    const [clase, titulo] = PILL[x.estado], t = x.turno, p = st.profesionales.find((y) => y.id === x.profesional_id);
    const libre = x.libres?.find((c) => c !== 6) ?? x.libres?.[0];   // el Salón, solo si no queda otro
    const sistema = {
      pisa: () => (!t ? 'No queda ningún consultorio libre a esa hora.' : `${x.prometido ? 'También se le prometió a' : 'Ese lugar lo tiene'} <strong>${esc(t.nombre)}</strong>, ${esc(rangos(t.horas))}.${libre ? ` A esa hora está libre el ${esc(nombreC(libre))}.` : ''}`),
      falta: () => 'No hay nada cargado a su nombre ese día.',
      distinta: () => `Está cargada ${esc(rangos(t.horas))} en el ${esc(nombreC(t.consultorio_id))}.`,
      sigue: () => `Sigue ocupando ${esc(cuando(t))} en el ${esc(nombreC(t.consultorio_id))}.`,
    }[x.estado]();
    const texto = x.estado === 'pisa' ? `Hola ${primerNombre(x.nombre)}! Te escribimos de Psico Studios por el ${fechaLarga(x.fecha).toLowerCase()} de ${rangos(x.horas)}. `
      + (libre ? `El ${nombreC(x.consultorio_id)} ya estaba tomado a esa hora, pero tenemos libre el ${nombreC(libre)}. ¿Te sirve?` : 'Ese horario ya estaba tomado. ¿Te sirve otro?')
      : `Hola ${primerNombre(x.nombre)}! Te escribimos de Psico Studios por el ${fechaLarga(x.fecha).toLowerCase()} de ${rangos(x.horas)}.`;
    const cargar = x.estado === 'falta' ? x.consultorio_id || libre : null;
    return `<div class="item"><h3>${esc(x.nombre)}</h3><span class="pill ${clase}">${titulo}</span>
      <p style="margin:.7em 0 0"><span class="suave chico">Por WhatsApp</span><br>${x.tipo === 'cancela' ? 'Canceló: ' : x.tipo === 'mueve' ? 'Se movió al: ' : ''}<strong>${esc(cuando(x))}</strong>${x.consultorio_id && x.tipo !== 'cancela' ? ` · ${esc(nombreC(x.consultorio_id))}` : ''}</p>
      <p style="margin:.5em 0 0"><span class="suave chico">En el sistema</span><br>${sistema}</p>
      <details class="cw-charla"><summary>Ver la charla</summary>${x.charla.map(([quien, txt]) => `<p class="${quien === 'equipo' ? 'eq' : ''}"><small>${quien === 'equipo' ? 'Equipo' : esc(primerNombre(x.nombre))}</small><br>${esc(txt)}</p>`).join('')}</details>
      <div class="acciones">${cargar ? `<button type="button" class="btn btn-acento btn-chico" data-cw-cargar="${x.id}" data-cons="${cargar}">Cargar reserva</button>` : `<button type="button" class="btn btn-borde btn-chico" data-cw-dia="${(t || x).fecha}">Ver el día</button>`}
        ${p?.whatsapp ? `<a class="btn btn-wa btn-chico" target="_blank" rel="noopener" href="${esc(waLink(p.whatsapp, texto))}">WhatsApp</a>` : ''}
        <button type="button" class="btn btn-borde btn-chico" data-cw-visto="${x.id}">Está bien así</button></div></div>`;
  }
  return { pintar, contar };
}
