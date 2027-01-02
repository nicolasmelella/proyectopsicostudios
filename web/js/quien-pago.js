// Panel → Cobros → "Quién pagó": fijos y reservas por horas del mes en una sola lista.
// Una transferencia figura paga recién cuando el equipo registra el pago.

// Cuánto falta por cada fijo. Si pagó de más en uno (registró todo junto), lo que sobra cubre sus otros fijos.
export function compensarFijos(fijos, cuentas) {
  const de = new Map(fijos.map((f) => [f.id, f.profesional_id])), sobra = new Map(), falta = new Map();
  for (const c of cuentas) if (de.has(c.fijo_id)) sobra.set(de.get(c.fijo_id), (sobra.get(de.get(c.fijo_id)) || 0) + Math.max(0, c.pagado - c.debe));
  for (const c of cuentas) if (de.has(c.fijo_id)) {
    const p = de.get(c.fijo_id), f = Math.max(0, c.debe - c.pagado), usa = Math.min(f, sobra.get(p));
    sobra.set(p, sobra.get(p) - usa); falta.set(c.fijo_id, f - usa);
  }
  return falta;
}

// reservas y fijos traen { profesionales: { nombre, whatsapp } }; cuentas = fijos_del_mes; avisos = ids de reservas con "Ya transferí"
export function agruparPagos({ reservas, fijos, cuentas, pagos, hoy, periodo, limiteFijo = 10, diasAntes = 1, restar, avisos = new Set() }) {
  const grupos = new Map();
  const de = (x) => {
    if (!grupos.has(x.profesional_id)) grupos.set(x.profesional_id, { id: x.profesional_id, nombre: x.profesionales?.nombre || '—', whatsapp: x.profesionales?.whatsapp, items: [] });
    return grupos.get(x.profesional_id);
  };
  const pagado = new Map();
  for (const p of pagos) if (!p.anulado && p.reserva_id) pagado.set(p.reserva_id, (pagado.get(p.reserva_id) || 0) + p.monto);
  const sumar = (x, it) => { const falta = it.falta ?? Math.max(0, it.debe - it.pagado); de(x).items.push({ ...it, falta, vencido: falta > 0 && it.limite < hoy }); };
  for (const r of reservas) {
    if (r.origen === 'excel' || !['pendiente', 'confirmada'].includes(r.estado)) continue;
    sumar(r, { tipo: 'reserva', id: r.id, fecha: r.fecha, horas: r.horas, consultorio: r.consultorios?.nombre, debe: r.precio_total, pagado: pagado.get(r.id) || 0,
      limite: restar(r.fecha, diasAntes), aviso: avisos.has(r.id) });
  }
  const cuenta = new Map(cuentas.map((c) => [c.fijo_id, c])), faltaFijo = compensarFijos(fijos, cuentas);
  for (const f of fijos) {
    const c = cuenta.get(f.id);
    if (!c || (!c.debe && !c.pagado)) continue;
    sumar(f, { tipo: 'fijo', id: f.id, dia: f.dia_semana, horas: f.horas, consultorio: f.consultorios?.nombre, debe: c.debe, pagado: c.pagado, falta: faltaFijo.get(f.id),
      limite: f.pagar_hasta || `${periodo}-${String(limiteFijo).padStart(2, '0')}` });
  }
  const lista = [...grupos.values()].map((g) => {
    const s = (k) => g.items.reduce((t, x) => t + x[k], 0);
    return { ...g, debe: s('debe'), pagado: s('pagado'), falta: s('falta'), vencido: g.items.some((x) => x.vencido), aviso: g.items.some((x) => x.aviso && x.falta) };
  });
  return {
    deben: lista.filter((g) => g.falta > 0).sort((a, b) => b.vencido - a.vencido || b.falta - a.falta),
    pagaron: lista.filter((g) => g.falta <= 0).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    cobrado: lista.reduce((t, g) => t + g.pagado, 0), falta: lista.reduce((t, g) => t + g.falta, 0),
    vencido: lista.reduce((t, g) => t + g.items.filter((x) => x.vencido).reduce((s, x) => s + x.falta, 0), 0),
  };
}

export function crearQuienPago({ $, $$, esc, pesos, rangos, fechaCorta, DIAS, DIAS_CORTOS, sb, st, hoyAR, sumarDias, errorEn, leerTodo, waLink, primerNombre, cobrarReserva, cobrarFijos }) {
  let sel = hoyAR().slice(0, 7), filtro = '';
  const que = (x) => (x.tipo === 'fijo' ? `Fijo · ${DIAS[x.dia].toLowerCase()} ${rangos(x.horas)}` : `${DIAS_CORTOS?.[new Date(x.fecha + 'T12:00:00Z').getUTCDay() || 7] || ''} ${fechaCorta(x.fecha)} · ${rangos(x.horas)}`).trim();
  const mensaje = (g) => {
    const alias = st.cfg.alias_transferencia && st.cfg.alias_transferencia !== 'COMPLETAR' ? `\nAlias: ${st.cfg.alias_transferencia}` : '';
    return [`Hola ${primerNombre(g.nombre)}! Te escribimos de Psico Studios. Te queda pendiente:`, '',
      ...g.items.filter((x) => x.falta).map((x) => `• ${que(x)} (${x.consultorio}): ${pesos(x.falta)}`), '', `Total: ${pesos(g.falta)}${alias}`, '', 'Si ya lo pagaste, avisanos. ¡Gracias!'].join('\n');
  };
  const coincide = (g) => g.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(filtro);

  async function pintar() {
    const cont = $('#quien-pago');
    cont.innerHTML = '<div class="cargando">Cargando…</div>';
    const ini = `${sel}-01`, fin = sumarDias(sumarDias(ini, 32).slice(0, 8) + '01', -1);
    try {
      const [r, f, c, a, pagos] = await Promise.all([
        sb.from('reservas').select('*, profesionales(nombre, whatsapp), consultorios(nombre)').gte('fecha', ini).lte('fecha', fin).in('estado', ['pendiente', 'confirmada']),
        sb.from('fijos').select('*, profesionales(nombre, whatsapp), consultorios(nombre)').eq('estado', 'activo'),
        sb.rpc('fijos_del_mes', { p_periodo: sel }), sb.rpc('alertas_pago'), leerTodo('pagos', 'id, reserva_id, monto, anulado'),
      ]);
      const error = [r, f, c, a].find((x) => x.error)?.error;
      if (error) throw error;
      const d = agruparPagos({ reservas: r.data, fijos: f.data, cuentas: c.data || [], pagos, hoy: hoyAR(), periodo: sel, limiteFijo: Number(st.cfg.dia_limite_pago_fijo || 10),
        diasAntes: Number(st.cfg.dias_antes_saldo || 1), restar: (x, n) => sumarDias(x, -n), avisos: new Set((a.data || []).filter((x) => x.aviso_transferencia_en && x.reserva_id).map((x) => x.reserva_id)) });
      mostrar(cont, d);
    } catch (e) { errorEn(null, e); }
  }

  function mostrar(cont, d) {
    const total = d.cobrado + d.falta;
    const kpi = (t, v, x, rojo) => `<div class="kpi"><div class="t">${t}</div><div class="v"${rojo ? ' style="color:var(--error)"' : ''}>${v}</div><div class="d">${x}</div></div>`;
    cont.innerHTML = `<div class="seccion-titulo"><h2>Quién pagó y quién no</h2><input type="month" id="qp-mes" value="${sel}" aria-label="Mes" style="max-width:190px"></div>
      <div class="kpis">${kpi('Ya pagaron', pesos(d.cobrado), total ? `${Math.round((d.cobrado / total) * 100)}% de lo del mes` : 'Nada reservado este mes')}
        ${kpi('Falta cobrar', pesos(d.falta), `${d.deben.length} ${d.deben.length === 1 ? 'profesional' : 'profesionales'}`)}
        ${kpi('Fuera de término', pesos(d.vencido), 'Ya pasó la fecha para pagar', d.vencido > 0)}</div>
      <div class="campo" style="max-width:360px"><label for="qp-buscar">Buscar profesional</label><input id="qp-buscar" type="search" value="${esc(filtro)}" autocomplete="off"></div>
      <div id="qp-listas"></div>`;
    $('#qp-mes').onchange = (e) => { if (e.target.value) { sel = e.target.value; pintar(); } };
    $('#qp-buscar').oninput = (e) => { filtro = e.target.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); listas(d); };
    listas(d);
  }

  function listas(d) {
    const deben = d.deben.filter(coincide), pagaron = d.pagaron.filter(coincide);
    $('#qp-listas').innerHTML = `<div class="seccion-titulo"><h2>No pagaron <span class="suave">(${deben.length})</span></h2></div>
      <div class="lista">${deben.map((g) => `<div class="item"><div class="qp-cab"><h3>${esc(g.nombre)}</h3><strong class="qp-monto">${pesos(g.falta)}</strong></div>
        ${g.aviso ? '<span class="pill pill-transf">Avisó que transfirió: revisar</span>' : g.vencido ? '<span class="pill pill-error">Fuera de término</span>' : '<span class="pill pill-alerta">Todavía está a tiempo</span>'}
        <ul class="qp-items">${g.items.filter((x) => x.falta).map((x) => `<li><span>${esc(que(x))} · ${esc(x.consultorio)}<br><small class="suave">${x.vencido ? 'Tenía' : 'Tiene'} hasta el ${esc(fechaCorta(x.limite))}${x.pagado ? ` · ya pagó ${pesos(x.pagado)}` : ''}</small></span>
          <span class="qp-der"><strong>${pesos(x.falta)}</strong>${x.tipo === 'reserva' ? `<button type="button" class="btn btn-borde btn-chico" data-qp-res="${x.id}">Registrar pago</button>` : ''}</span></li>`).join('')}</ul>
        <div class="acciones">${g.items.some((x) => x.tipo === 'fijo' && x.falta) ? `<button type="button" class="btn btn-acento btn-chico" data-qp-fijo="${g.id}">Registrar pago del fijo</button>` : ''}
          ${g.whatsapp ? `<a class="btn btn-wa btn-chico" target="_blank" rel="noopener" href="${esc(waLink(g.whatsapp, mensaje(g)))}">WhatsApp</a>` : '<span class="suave chico">Sin WhatsApp cargado</span>'}</div></div>`).join('')
        || `<p class="suave">${filtro ? 'Nadie con ese nombre debe este mes.' : 'Nadie debe nada este mes.'}</p>`}</div>
      <div class="seccion-titulo"><h2>Pagaron <span class="suave">(${pagaron.length})</span></h2></div>
      ${pagaron.length ? `<div class="co-tabla"><table class="tabla"><thead><tr><th>Profesional</th><th>Qué alquiló</th><th>Pagó</th></tr></thead><tbody>
        ${pagaron.map((g) => { const n = g.items.filter((x) => x.tipo === 'reserva').length, fj = g.items.filter((x) => x.tipo === 'fijo').length;
          return `<tr><td><strong>${esc(g.nombre)}</strong></td><td>${[fj && `${fj} ${fj === 1 ? 'fijo' : 'fijos'}`, n && `${n} ${n === 1 ? 'reserva' : 'reservas'} por horas`].filter(Boolean).join(' y ')}</td><td>${pesos(g.pagado)} <span class="pill pill-ok">Pagado</span></td></tr>`; }).join('')}</tbody></table></div>`
        : '<p class="suave">Todavía nadie completó el pago de este mes.</p>'}
      <p class="suave chico" style="margin-top:12px">Una transferencia figura como paga recién cuando alguien registra el pago acá.</p>`;
    $$('[data-qp-res]').forEach((b) => (b.onclick = () => cobrarReserva(Number(b.dataset.qpRes))));
    $$('[data-qp-fijo]').forEach((b) => (b.onclick = () => {
      const g = d.deben.find((x) => x.id === Number(b.dataset.qpFijo)), fs = g.items.filter((x) => x.tipo === 'fijo'), s = (k) => fs.reduce((t, x) => t + x[k], 0);
      cobrarFijos({ id: g.id, nombre: g.nombre, debe: s('debe'), pag: s('pagado'), falta: s('falta') }, sel);
    }));
  }
  return { pintar };
}
