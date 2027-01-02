// Panel → Inicio → "Agenda" → "Esta semana" y "Próxima semana": ocupación, lugares libres y agenda.
import { FIJO, FLOTANTE, activarCielo, conGlobo, encabezado, num, pct, subirNumeros } from './hoja-comun.js';
import { MARCA, avisoSupervisor, libresDe, tramos, turnosDe } from './hoja-hoy.js';

// Mañana y tarde de cada día que queda, de la más vacía a la más llena
export function franjasVacias(dias, corte) {
  return dias.flatMap(({ d, horas }) => [['a la mañana', (h) => h < corte], ['a la tarde', (h) => h >= corte]].map(([nombre, es]) => {
    const l = horas.filter((x) => es(x.h)), libres = l.reduce((s, x) => s + x.libres.length, 0);
    return { d, nombre, horas: l.filter((x) => x.libres.length).map((x) => x.h), libres, parte: l.length ? libres / l.length : 0 };
  })).filter((x) => x.libres).sort((a, b) => b.parte - a.parte || a.d.localeCompare(b.d));
}

export function crearSemana({ $, $$, esc, rangos, fechaCorta, fechaLarga, DIAS, DIAS_CORTOS, diaSemana, sumarDias, hoyAR, horaAR, st, llamar, capacidad, verDeuda, verDia, ofrecer, agendar, abrirDetalle, supervisor }) {
  // Devuelve false si mientras cargaba se eligió otra vista
  return async function pintarSemana(cont, { proxima, selector, sigue, nuevo, pesos }) {
    const hoy = hoyAR(), ahora = horaAR(), ab = Number(st.cfg.hora_apertura || 8), ci = Number(st.cfg.hora_cierre || 21);
    const lun = sumarDias(hoy, 1 - diaSemana(hoy) + (proxima ? 7 : 0)), sab = sumarDias(lun, 5), ra = { ini: sumarDias(lun, -7), fin: sumarDias(sab, -7) }, r = { ini: lun, fin: sab };
    const [S, C, A0, W] = await Promise.all([llamar('tablero', { p_desde: r.ini, p_hasta: r.fin }), llamar('tablero', { p_desde: ra.ini, p_hasta: ra.fin }), llamar('agenda', { p_desde: r.ini, p_hasta: r.fin }), supervisor?.calendario()]);
    const wa = (W?.filas || []).filter((f) => f.fecha >= r.ini && f.fecha <= r.fin), A = A0.concat(wa);   // lo confirmado por chat y sin cargar también ocupa lugar
    if (!sigue()) return false;
    const cons = st.consultorios.filter((c) => c.activo), horas = Array.from({ length: ci - ab }, (_, i) => ab + i), dias = Array.from({ length: 6 }, (_, i) => sumarDias(lun, i));
    const hd = new Map(S.por_fecha.map((x) => [x.fecha, x.horas])), cap = capacidad(r, S), oc = S.horas / (cap || 1), ocC = C.horas / (capacidad(ra, C) || 1), contra = proxima ? 'Esta semana' : 'La semana pasada';
    const turnos = turnosDe(A, '', 0), sin = turnos.filter((t) => !t.pagado), fijos = turnos.filter((t) => t.tipo === 'fijo').length;
    // de cada promesa, un solo renglón con sus horas
    const prom = [...wa.reduce((g, f) => { const k = [f.fecha, f.consultorio_id, f.acuerdos].join('|'); g.has(k) ? g.get(k).horas.push(f.hora) : g.set(k, { ...f, horas: [f.hora] }); return g; }, new Map()).values()];
    const marca = (t) => { const m = W && t.horas.map((h) => W.marcas.get(`${t.fecha}|${t.consultorio_id}|${h}`)).find(Boolean); return m ? `<small class="wa-${m.clase}">${MARCA[m.clase]}</small>` : ''; };
    const paso = (d, h) => d < hoy || (d === hoy && h <= ahora);
    const todo = new Map(dias.map((d) => [d, libresDe(A, d, cons, ab, ci)]));
    const quedan = dias.filter((d) => d >= hoy).map((d) => ({ d, horas: todo.get(d).filter((x) => !paso(d, x.h)) })), libres = quedan.reduce((s, x) => s + x.horas.reduce((t, y) => t + y.libres.length, 0), 0);
    const vacias = franjasVacias(quedan, Number(st.cfg.hora_fin_manana || 14)).slice(0, 4), nom = (c) => cons.find((x) => x.id === c)?.nombre || '';
    const cs = cons.map((c) => { const x = S.por_consultorio.find((y) => y.consultorio_id === c.id) || { horas: 0, horas_fijo: 0 }; return { c, h: x.horas, f: x.horas_fijo }; }).sort((a, b) => b.h - a.h), maxC = Math.max(...cs.map((x) => x.h), 1);
    const hs = horas.map((h) => ({ h, v: S.calor.filter((x) => x.hora === h).reduce((s, x) => s + x.horas, 0) / (6 * cons.length || 1) })), maxH = Math.max(...hs.map((x) => x.v), 0.01), pico = hs.find((x) => x.v === maxH)?.h;
    const dif = Math.round((oc - ocC) * 100);

    cont.innerHTML = `
      ${encabezado({ hora: ahora, arriba: `Del ${fechaCorta(lun)} al ${fechaCorta(sab)}`, titulo: proxima ? 'La próxima semana' : 'Esta semana',
        frase: turnos.length ? `${turnos.length} ${turnos.length === 1 ? 'turno' : 'turnos'}${sin.length ? `, ${sin.length} sin pagar` : ', todo pagado'}.` : 'Todavía no hay turnos.', botones: selector })}
      <div class="tb-grid">${avisoSupervisor(W?.mal || [], esc)}
        <article class="tb-card hy-todo"><h3>Las reservas de la semana</h3><p>Tocá un turno para verlo, cobrarlo o cambiarlo.</p><div class="se-agenda">${dias.map((d) => {
          const l = turnos.map((t, i) => ({ t, i })).filter((x) => x.t.fecha === d);
          return `<div class="${d === hoy ? 'hoy' : ''}"><button class="tit" data-d="${d}">${DIAS_CORTOS[diaSemana(d)]} ${fechaCorta(d)}</button>${l.slice(0, 10).map(({ t, i }) => `<button class="t-${t.tipo}" data-t="${i}"><b>${esc(rangos(t.horas))}</b>${esc(t.nombre || 'Sin nombre')}<small>${esc(nom(t.consultorio_id))}${t.pagado ? '' : ' · <em>falta pagar</em>'}</small>${marca(t)}</button>`).join('') || (prom.some((p) => p.fecha === d) ? '' : '<span class="nada">Sin turnos</span>')}${prom.filter((p) => p.fecha === d).map((p) => `<button class="t-wa" data-acuerdo="${p.acuerdos}"><b>${esc(rangos(p.horas))}</b>${esc(p.nombre)}<small>${esc(nom(p.consultorio_id))} · ${p.choca ? '⚠ se pisa' : 'sin cargar'}</small></button>`).join('')}${l.length > 10 ? `<button class="tb-link" data-d="${d}">y ${l.length - 10} más</button>` : ''}${d >= hoy ? `<button class="mas" data-n="${d}">+ Agendar</button>` : ''}</div>`; }).join('')}</div>
          <div class="tb-ley"><span><i style="background:${FIJO}"></i>Fijo</span><span><i style="background:${FLOTANTE}"></i>Flotante</span>${W ? '<span><i class="h-wa"></i>Confirmado por WhatsApp, sin cargar</span>' : ''}</div></article>
        <article class="tb-card tb-ancha"><h3>Dónde hay lugar</h3><p>Más oscuro, más lleno. El número es cuántos consultorios quedan libres. Tocá uno para agendar.</p>
          <div class="hy-mapa se-mapa" style="--c:${horas.length}"><span></span>${horas.map((h) => `<small>${h}</small>`).join('')}${dias.map((d) => `<b>${DIAS_CORTOS[diaSemana(d)]} ${Number(d.slice(8))}</b>${todo.get(d).map((x) => {
            const o = cons.length - x.libres.length, v = o / (cons.length || 1), ya = paso(d, x.h);
            return `<button data-d="${d}" data-h="${x.h}" data-o="${o}" class="${ya ? 'paso' : v > 0.6 ? 'osc' : ''}" ${ya ? '' : `style="background:rgba(31,79,184,${(o ? 0.14 + v * 0.86 : 0.04).toFixed(2)})"`} aria-label="${esc(fechaLarga(d))}, ${x.h} hs: ${x.libres.length} libres">${ya ? '' : x.libres.length}</button>`; }).join('')}`).join('')}</div></article>
        <article class="tb-card tb-tipos"><h3>Lo más vacío</h3><p>Por dónde conviene empezar a ofrecer</p><div id="se-vacias">${vacias.length ? vacias.map((x, i) => `<div class="tb-persona"><p><strong>${DIAS[diaSemana(x.d)]} ${x.nombre}</strong>${num(x.libres)} horas libres</p><button class="tb-link" data-i="${i}">Ofrecer</button></div>`).join('') : '<p class="tb-vacio">No quedan horas libres en la semana.</p>'}</div></article>

        <article class="tb-card tb-principal hy-principal"><h3>Ocupación de la semana</h3><div class="tb-hero" data-sube="${Math.round(oc * 100)}" data-fin="%">${pct(oc)}</div>
          <p>${num(S.horas)} horas de ${num(cap)} · ${contra}, ${pct(ocC)}${proxima || !dif ? '' : ` <span class="${dif > 0 ? 'sube' : 'baja'}">${dif > 0 ? '▲' : '▼'} ${Math.abs(dif)} ${Math.abs(dif) === 1 ? 'punto' : 'puntos'}</span>`}</p>
          <div class="se-dias">${dias.map((d) => { const v = (hd.get(d) || 0) / (capacidad({ ini: d, fin: d }, { bloq_horas: 0 }) || 1); return `<button data-d="${d}" class="${d === hoy ? 'ya' : ''}" aria-label="${esc(fechaLarga(d))}: ${pct(v)} ocupado"><strong>${pct(v)}</strong><span><i style="height:${Math.min(100, v * 100)}%"></i></span><small>${DIAS_CORTOS[diaSemana(d)]} ${Number(d.slice(8))}</small></button>`; }).join('')}</div></article>
        <article class="tb-card tb-kpi"><h3>Turnos</h3><div class="tb-v" data-sube="${turnos.length}">${turnos.length}</div><p>${fijos} de fijos · ${turnos.length - fijos} flotantes</p></article>
        <article class="tb-card tb-kpi"><h3>Horas libres</h3><div class="tb-v" data-sube="${libres}">${num(libres)}</div><p>${proxima ? 'En toda la semana' : 'De acá al sábado'}</p></article>
        <article class="tb-card tb-kpi"><h3>Profesionales</h3><div class="tb-v" data-sube="${S.n_profesionales}">${S.n_profesionales}</div><p>${contra}: ${C.n_profesionales}</p></article>
        <button class="tb-card tb-kpi tb-boton" id="se-cobrar"><h3>Turnos sin pagar</h3><div class="tb-v" data-sube="${sin.length}">${sin.length}</div><p>De ${turnos.length} · <u>ver quién</u></p></button>

        <article class="tb-card se-mitad"><h3>¿A qué hora se llena?</h3><p>Consultorios ocupados, promedio de la semana</p><div class="tb-cols">${hs.map((x, i) => `<div class="tb-col ${x.h === pico ? 'top' : ''}" tabindex="0" data-i="${i}" aria-label="${x.h} hs: ${pct(x.v)}"><span>${x.h === pico ? pct(x.v) : ''}</span><i style="--a:${(x.v / maxH) * 100}%;--n:${i}"></i><small>${x.h}</small></div>`).join('')}</div></article>
        <article class="tb-card se-mitad"><h3>Consultorios</h3><p>Horas ocupadas en la semana</p><div class="tb-filas" id="se-cons">${cs.map((x, i) => `<div class="tb-fila" tabindex="0" data-i="${i}"><span>${esc(x.c.nombre)}</span><div><i style="--a:${(x.h / maxC) * 100}%;--n:${i}"></i></div><strong>${num(x.h)} h</strong></div>`).join('')}</div></article>
      </div>`;
    activarCielo(cont);
    $$('#hoja-hoy :is(.se-dias, .se-agenda) [data-d]').forEach((b) => (b.onclick = () => verDia(b.dataset.d)));
    $$('#hoja-hoy .se-agenda [data-t]').forEach((b) => (b.onclick = () => abrirDetalle(turnos[b.dataset.t])));
    $$('#hoja-hoy .se-agenda [data-n]').forEach((b) => (b.onclick = () => agendar({ fecha: b.dataset.n })));
    $$('#hoja-hoy .se-mapa button').forEach((b) => (b.onclick = () => {
      const h = Number(b.dataset.h), libre = todo.get(b.dataset.d).find((x) => x.h === h).libres[0];
      if (b.classList.contains('paso') || !libre) return verDia(b.dataset.d);   // pasado o lleno: se mira el día
      agendar({ consultorio: libre, fecha: b.dataset.d, horas: [h] });
    }));
    $('#se-cobrar').onclick = () => verDeuda();
    $$('#se-vacias [data-i]').forEach((b) => (b.onclick = () => { const x = vacias[b.dataset.i];
      ofrecer({ titulo: 'Ofrecer las horas libres', texto: `¡Hola! En Psico Studios nos quedaron consultorios libres el ${fechaLarga(x.d).toLowerCase()} ${tramos(x.horas)} hs. ¿Querés que te guarde uno? Podés reservarlo directo acá: https://reservas.psicostudios.com` }); }));
    conGlobo('#hoja-hoy .se-mapa button', (el) => [[`${cons.length - el.dataset.o} de ${cons.length} libres`, ''], [`${DIAS[diaSemana(el.dataset.d)]}`, `de ${el.dataset.h} a ${Number(el.dataset.h) + 1} hs`]]);
    conGlobo('#hoja-hoy .tb-col', (el) => { const x = hs[el.dataset.i]; return [[pct(x.v), `de ${x.h} a ${x.h + 1} hs`]]; });
    conGlobo('#se-cons .tb-fila', (el) => { const x = cs[el.dataset.i]; return [[`${num(x.h)} h`, x.c.nombre], [num(x.f), 'de fijo', FIJO], [num(x.h - x.f), 'flotantes', FLOTANTE]]; });
    if (nuevo) subirNumeros(cont, pesos);
    return true;
  };
}
