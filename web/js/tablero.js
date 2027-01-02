// Panel → Inicio → "Tablero": el mes de un vistazo. Usa las mismas cuentas que "Números" (función tablero de la base).
// Por ahora solo se ve en la demo.
import { barrasMes, columnas, diaVacio } from './tablero-horas.js';
import { ciudad, frasco, momentoDe, monedasDe, saludoDe } from './tablero-dibujos.js';

const FIJO = '#1f4fb8', FLOTANTE = '#d8578f';   // par validado para daltonismo; el azul es fijo y el rosa flotante, como en Mi espacio
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mayus = (t) => t[0].toUpperCase() + t.slice(1);

// Horas acumuladas día por día de un mes: [{ dia, total }]
export function acumular(porFecha, ini, fin) {
  const m = new Map(porFecha.map((x) => [x.fecha, x.horas])), dias = Number(fin.slice(8));
  let total = 0;
  return Array.from({ length: dias }, (_, i) => { const dia = i + 1; total += m.get(`${ini.slice(0, 8)}${String(dia).padStart(2, '0')}`) || 0; return { dia, total }; });
}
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
// Máximo redondo para el eje
export function techo(n) { const p = 10 ** Math.floor(Math.log10(Math.max(n, 1))); return [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= n) || 10; }

// Lo que falta para la meta, en plata, en horas y por día que queda (sin domingos)
export function paraLaMeta({ meta, valor, cobrado = 0, horas, diasQuedan }) {
  const falta = Math.max(0, meta - Math.max(valor, cobrado)), hs = falta && horas ? Math.ceil(falta / (valor / horas)) : 0;
  return { falta, horas: hs, porDia: hs && diasQuedan ? Math.ceil(hs / diasQuedan) : 0 };
}

export function crearTablero({ $, $$, esc, pesos, rangos, fechaCorta, fechaLarga, DIAS_CORTOS, diaSemana, sumarDias, hoyAR, horaAR, st, llamar, capacidad, sb, irA, verDia, cobrar, DIAS, errorEn }) {
  let cielo = null, vista = 'puntos', mes = null, dibujado = null, hora = null, filasHoy = [];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rango = (m) => ({ ini: `${m}-01`, fin: sumarDias(`${sumarDias(`${m}-01`, 32).slice(0, 7)}-01`, -1) });
  const antesDe = (m) => sumarDias(`${m}-01`, -1).slice(0, 7), despuesDe = (m) => sumarDias(`${m}-01`, 32).slice(0, 7);
  const nombre = (m) => MESES[Number(m.slice(5)) - 1], pct = (x) => `${Math.round(x * 100)}%`, num = (n) => n.toLocaleString('es-AR');

  // ---- detalle al pasar el mouse, tocar o llegar con el teclado
  function globo(ev, el, partes) {
    const g = $('#tb-globo'); g.textContent = '';
    partes.forEach(([valor, txt, color]) => {
      const f = document.createElement('div');
      if (color) { const l = document.createElement('i'); l.style.background = color; f.append(l); }
      const b = document.createElement('strong'); b.textContent = valor; f.append(b, ` ${txt}`); g.append(f);
    });
    g.classList.remove('oculto');
    const r = el.getBoundingClientRect(), x = ev?.clientX ?? r.left + r.width / 2, y = ev?.clientY ?? r.top;
    g.style.left = `${Math.min(innerWidth - g.offsetWidth - 8, Math.max(8, x - g.offsetWidth / 2))}px`;
    g.style.top = `${y - g.offsetHeight - 14 < 8 ? y + 18 : y - g.offsetHeight - 14}px`;
  }
  const sinGlobo = () => $('#tb-globo')?.classList.add('oculto');
  function conGlobo(sel, partes) {
    $$(sel).forEach((el) => {
      const ver = (e) => globo(e.type === 'focus' ? null : e, el, partes(el));
      el.addEventListener('pointermove', ver); el.addEventListener('pointerdown', ver); el.addEventListener('focus', ver);
      el.addEventListener('pointerleave', sinGlobo); el.addEventListener('blur', sinGlobo);
    });
  }

  async function pintar() {
    const hoy = hoyAR(); mes ||= hoy.slice(0, 7);
    const pedido = mes, r = rango(mes), ra = rango(antesDe(mes)), cont = $('#tablero');
    if (!dibujado) cont.innerHTML = '<div class="cargando">Calculando…</div>'; else cont.classList.add('tb-espera');
    let S, C, P, A, K;
    try {
      [S, C, P, A, K] = await Promise.all([llamar('tablero', { p_desde: r.ini, p_hasta: r.fin }), llamar('tablero', { p_desde: ra.ini, p_hasta: ra.fin }),
        llamar('pendientes_cobro', {}), llamar('agenda', { p_desde: hoy, p_hasta: sumarDias(hoy, 7) }),
        sb.from('comprobantes').select('id').eq('estado', 'pendiente').then((x) => x.data || [])]);
    } catch (err) { cont.classList.remove('tb-espera'); return errorEn(null, err); }
    if (pedido !== mes) return;   // mientras cargaba eligió otro mes
    const nuevo = dibujado !== mes; dibujado = mes;
    cont.classList.remove('tb-espera'); cont.classList.toggle('tb-entra', nuevo && !quieto);
    const enCurso = mes === hoy.slice(0, 7), futuro = mes > hoy.slice(0, 7), prev = nombre(antesDe(mes));
    const oc = S.horas / (capacidad(r, S) || 1), ocC = C.horas / (capacidad(ra, C) || 1);
    // Con el mes sin terminar no se compara contra un mes completo: se dice en cuánto cerró el anterior
    const contra = (a, b, fmt, puntos) => {
      if (enCurso || futuro || !b) return b ? `${mayus(prev)} cerró en ${fmt(b)}` : `Sin datos de ${prev}`;
      const d = Math.round(puntos ? (a - b) * 100 : (a / b - 1) * 100);
      return d ? `<span class="${d > 0 ? 'sube' : 'baja'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${puntos ? (Math.abs(d) === 1 ? ' punto' : ' puntos') : '%'}</span> contra ${prev}` : `Igual que ${prev}`;
    };
    const fijas = S.por_tipo.fijo || 0, sueltas = S.por_tipo.suelta || 0, deMas = S.cobrado > S.valor;   // puede entrar plata de otros meses
    const cons = st.consultorios.filter((c) => c.activo), corto = (c) => c.nombre.replace(/^Consultorio\s*/i, 'C');

    // ---- meta: el objetivo de cobros de Precios y ajustes o, si no hay, lo que se alquiló el mes anterior
    const propia = Number(st.cfg.objetivo_mensual) || 0, meta = propia || C.valor || S.valor || 0;
    let quedan = 0; if (enCurso) for (let d = hoy; d <= r.fin; d = sumarDias(d, 1)) if (diaSemana(d) !== 7) quedan++;
    const pm = paraLaMeta({ meta, valor: S.valor, cobrado: S.cobrado, horas: S.horas, diasQuedan: quedan }), mo = monedasDe(S.valor, S.cobrado, meta);
    const fraseMeta = !meta ? 'Poné una meta para ver cuánto falta.' : !pm.falta ? (S.cobrado >= meta ? '<strong>¡Meta cumplida!</strong>' : 'Con lo alquilado llegás. <strong>Falta cobrarlo.</strong>')
      : !enCurso ? `${futuro ? 'Faltan' : 'Faltaron'} <strong>${pesos(pm.falta)}</strong>.` : `Faltan <strong>${pesos(pm.falta)}</strong>${pm.horas ? `: unas ${num(pm.horas)} horas más${pm.porDia ? `, ${pm.porDia} por día` : ''}` : ''}.`;
    // ---- saludo
    const deHoy = turnosDe(A.filter((f) => f.fecha === hoy), hoy, 0), sinPagar = deHoy.filter((t) => !t.pagado).length, ahora = horaAR();
    cielo ||= momentoDe(ahora);
    const fraseHoy = !deHoy.length ? 'Hoy no hay turnos.' : `Hoy hay ${deHoy.length} ${deHoy.length === 1 ? 'turno' : 'turnos'}${sinPagar ? `, ${sinPagar} sin pagar` : ', todo pagado'}.`;

    cont.innerHTML = `
      <div class="tb-saludo" data-cielo="${cielo}">${ciudad()}<div><p>${esc(fechaLarga(hoy))}</p><h2>${saludoDe(ahora)}${st.yo?.nombre ? `, <br>${esc(st.yo.nombre)}` : ''}</h2><p>${fraseHoy}</p></div>
        <button id="tb-cielo" aria-label="Cambiar entre día, tarde y noche"></button></div>
      <div class="tb-top"><h2>${mayus(nombre(mes))} ${mes.slice(0, 4)}</h2>
        <div class="tb-nav"><button class="btn btn-borde btn-chico" id="tb-ant" aria-label="Mes anterior">◀</button><button class="btn btn-borde btn-chico" id="tb-hoy" ${enCurso ? 'disabled' : ''}>Este mes</button><button class="btn btn-borde btn-chico" id="tb-sig" aria-label="Mes siguiente">▶</button><button class="btn btn-borde btn-chico" id="tb-bajar">Bajar informe</button></div>
        ${enCurso ? '<p class="suave chico">Cuenta lo que ya pasó y lo que ya está reservado hasta fin de mes.</p>' : ''}</div>
      <div class="tb-grid">
        <article class="tb-card tb-principal"><h3>Alquilado en el mes</h3><div class="tb-hero" data-sube="${S.valor}" data-pesos>${pesos(S.valor)}</div>
          <p>${contra(S.valor, C.valor, pesos)}</p>
          <ul class="tb-monedas"><li><i class="ll"></i>Cobrado <strong>${pesos(S.cobrado)}</strong> ${deMas ? '<small>incluye pagos de otros meses</small>' : ''}</li>${mo.vacias ? `<li><i class="va"></i>Alquilado, sin cobrar <small>con eso llegás al ${pct(S.valor / meta)}</small></li>` : ''}</ul>
          <div class="tb-meta"><p>Meta: <strong>${pesos(meta)}</strong>${!propia && C.valor ? ` <small>(igualar ${prev})</small>` : ''} <button class="tb-lapiz" id="tb-meta-ed">Cambiar</button></p>
            <form id="tb-meta-f" class="oculto"><label for="tb-meta-v">Objetivo de cobros por mes</label><input id="tb-meta-v" inputmode="numeric" autocomplete="off" value="${meta ? num(Math.round(meta)) : ''}"><button>Guardar</button></form><p>${fraseMeta}</p></div>
          <div class="tb-frasco-c">${frasco(mo, `Cobrado: ${pct(meta ? S.cobrado / meta : 0)} de la meta`)}<strong>${pct(meta ? S.cobrado / meta : 0)}</strong><small>cobrado</small></div></article>
        <article class="tb-card tb-kpi"><h3>Ocupación</h3><div class="tb-v" data-sube="${Math.round(oc * 100)}" data-fin="%">${pct(oc)}</div><p>${contra(oc, ocC, pct, true)}</p><div class="tb-mini" data-mini="oc"></div></article>
        <article class="tb-card tb-kpi"><h3>Horas alquiladas</h3><div class="tb-v" data-sube="${S.horas}">${num(S.horas)}</div><p>${contra(S.horas, C.horas, (n) => `${num(n)} h`)}</p><div class="tb-mini" data-mini="horas"></div></article>
        <article class="tb-card tb-kpi"><h3>Profesionales</h3><div class="tb-v" data-sube="${S.n_profesionales}">${S.n_profesionales}</div><p>${mayus(prev)}: ${C.n_profesionales}</p><div class="tb-mini" data-mini="prof"></div></article>
        <button class="tb-card tb-kpi tb-boton" id="tb-cobrar"><h3>Falta cobrar hoy</h3><div class="tb-v" data-sube="${P.total}" data-pesos>${pesos(P.total)}</div><p>${P.items.length} ${P.items.length === 1 ? 'pendiente' : 'pendientes'} · <u>ver quién</u></p></button>

        <article class="tb-card tb-ancha"><div class="tb-cab"><div><h3>Horas día por día</h3><p id="tb-vamos">Horas alquiladas en ${nombre(mes)}</p></div>
          <div class="tb-vistas" role="group" aria-label="Cómo verlo">${[['puntos', 'Puntos'], ['3d', '3D'], ['linea', 'Comparar']].map(([k, t]) => `<button data-v="${k}" aria-pressed="${vista === k}">${t}</button>`).join('')}</div></div>
          <div class="tb-ley" id="tb-ley"></div><div id="tb-linea"></div><div class="tb-aviso oculto" id="tb-aviso"></div></article>
        <article class="tb-card tb-tipos tb-necesita"><div class="tb-cab"><h3>Te necesita <b>${P.items.length + K.length}</b></h3><button class="tb-link" id="tb-todos">Ver todo</button></div><div id="tb-nec"></div></article>
        <article class="tb-card tb-espacio"><h3>El espacio, hoy</h3><p>Encendido: ocupado. Mové la hora para ver el día.</p>
          <div id="tb-iso"></div><label class="tb-hora"><output id="tb-hora-t"></output><input type="range" id="tb-hora" min="${st.cfg.hora_apertura || 8}" max="${(st.cfg.hora_cierre || 21) - 1}" step="1" aria-label="Hora de hoy"></label></article>
        <article class="tb-card tb-turnos"><h3>Próximos turnos</h3><div id="tb-prox"></div></article>

        <article class="tb-card tb-ancha"><h3>Mes a mes</h3><p>El contorno es lo alquilado; el relleno, lo cobrado. Tocá un mes para abrirlo.</p><div id="tb-meses"><div class="cargando">Calculando…</div></div></article>
        <article class="tb-card tb-tipos"><h3>Fijo y flotante</h3><p>De las horas del mes</p><div id="tb-dona"></div></article>

        <article class="tb-card tb-tercio"><h3>Los días del mes</h3><p>Más oscuro, más lleno. Tocá uno para ver su agenda.</p><div id="tb-dias"></div></article>
        <article class="tb-card tb-tercio"><h3>¿A qué hora se llena?</h3><p>Consultorios ocupados, promedio del mes</p><div id="tb-horas"></div></article>
        <article class="tb-card tb-tercio"><h3>Consultorios</h3><p>Horas ocupadas sobre las disponibles</p><div id="tb-cons"></div></article>
      </div>
      <div id="tb-globo" class="tb-globo oculto" role="status"></div>`;

    $('#tb-ant').onclick = () => { mes = antesDe(mes); pintar(); };
    $('#tb-sig').onclick = () => { mes = despuesDe(mes); pintar(); };
    $('#tb-hoy').onclick = () => { mes = null; pintar(); };
    $('#tb-cielo').onclick = () => { const o = ['dia', 'tarde', 'noche']; cielo = o[(o.indexOf(cielo) + 1) % 3]; $('.tb-saludo').dataset.cielo = cielo; };
    const fm = $('#tb-meta-f'), vm = $('#tb-meta-v');
    $('#tb-meta-ed').onclick = () => { fm.classList.toggle('oculto'); if (!fm.classList.contains('oculto')) vm.select(); };
    fm.onsubmit = async (e) => {
      e.preventDefault();
      const v = String(Number(vm.value.replace(/\D/g, '')) || 0);   // 0 = sin objetivo: se compara con el mes anterior
      const { data, error } = await sb.from('config').update({ valor: v }).eq('clave', 'objetivo_mensual').select();
      if (error || !data?.length) return errorEn(null, error || { message: 'NO_AUTORIZADO' });
      st.cfg.objetivo_mensual = v; pintar();
    };
    $('#tb-cobrar').onclick = () => irA('quien-pago');

    const hd = new Map(S.por_fecha.map((x) => [x.fecha, x.horas])), lista = [];
    for (let d = r.ini; d <= r.fin; d = sumarDias(d, 1)) lista.push({ d, h: hd.get(d) || 0, v: (hd.get(d) || 0) / (capacidad({ ini: d, fin: d }, S) || 1), dom: diaSemana(d) === 7 });
    const la = acumular(S.por_fecha, r.ini, r.fin), lb = acumular(C.por_fecha, ra.ini, ra.fin), dh = Number(hoy.slice(8));
    if (enCurso && C.horas) $('#tb-vamos').innerHTML = `Al día ${dh} van <strong>${num(la[dh - 1].total)} h</strong>. En ${prev}, a esta altura, iban <strong>${num(lb[Math.min(dh, lb.length) - 1].total)} h</strong>.`;
    const hasta = enCurso ? dh : futuro ? 0 : 31, lg = (c, t) => `<span>${c}${t}</span>`;
    const graf = () => {
      $$('.tb-vistas button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === vista));
      if (vista === 'linea') {
        $('#tb-ley').innerHTML = lg(`<i style="background:${FIJO}"></i>`, mayus(nombre(mes))) + (enCurso ? lg(`<i style="background:${FIJO};opacity:.4"></i>`, 'Ya reservado') : '') + lg('<i style="background:#8b94a8"></i>', `${mayus(prev)}, horas sumadas`);
        return linea(la, lb, hasta, mayus(nombre(mes)), mayus(prev));
      }
      const el = $('#tb-linea'), g = columnas(lista, { W: Math.max(280, el.clientWidth), hasta, hoyI: enCurso ? dh - 1 : -1, modo: vista, color: FIJO });
      el.innerHTML = g.svg;
      const cl = vista === '3d' ? 'q' : 'p', cada = vista === 'puntos' ? ` · cada punto, ${g.k} ${g.k === 1 ? 'hora' : 'horas'}` : '';
      $('#tb-ley').innerHTML = (hasta ? lg(`<i class="${cl}"></i>`, (enCurso ? 'Hasta hoy' : 'Alquiladas') + (hasta === 31 || !enCurso ? cada : '')) : '') + (hasta < lista.length && !(!enCurso && !futuro) ? lg(`<i class="${cl} v"></i>`, `Ya reservadas${cada}`) : '');
      conGlobo('#tb-linea .tb-dia', (e) => { const x = lista[e.dataset.i]; return [[`${num(x.h)} h`, x.d > hoy ? 'ya reservadas' : 'alquiladas'], [fechaLarga(x.d), x.dom ? '· cerrado' : `· ${pct(x.v)} ocupado`]]; });
    };
    $$('.tb-vistas button').forEach((b) => (b.onclick = () => { vista = b.dataset.v; sinGlobo(); graf(); }));
    graf();
    // ---- aviso: dónde hay lugar para llenar
    const vac = enCurso && diaVacio(lista, hoy, sumarDias(hoy, 14));
    if (vac) {
      $('#tb-aviso').innerHTML = `<span><strong>${esc(fechaLarga(vac.d))}</strong> es el día más vacío de las próximas dos semanas: ${vac.h ? `hay ${num(vac.h)} h reservadas` : "no hay nada reservado"}.</span><button class="tb-negro">Ver agenda</button>`;
      $('#tb-aviso').classList.remove('oculto'); $('#tb-aviso button').onclick = () => verDia(vac.d);
    }
    // ---- te necesita: primero los turnos que ya pasaron sin pagar, después los fijos; de mayor a menor
    const nec = P.items.map((x) => x).sort((a, b) => (a.tipo === 'fijo') - (b.tipo === 'fijo') || b.falta - a.falta).slice(0, K.length ? 2 : 3);
    $('#tb-nec').innerHTML = (K.length ? `<div class="tb-nota"><p><strong>${K.length} ${K.length === 1 ? 'comprobante' : 'comprobantes'} para revisar</strong>Subieron la captura de la transferencia</p><button class="tb-negro" data-k>Revisar</button></div>` : '')
      + nec.map((x, i) => `<div class="tb-nota"><p><strong>${esc(x.nombre || 'Sin nombre')} · ${pesos(x.falta)}</strong>${x.tipo === 'fijo' ? `Fijo de los ${DIAS[x.detalle.dia_semana].toLowerCase()} ${esc(rangos(x.detalle.horas))}, este mes` : `${esc(fechaLarga(x.detalle.fecha))} · ${esc(rangos(x.detalle.horas))}`}</p><button class="tb-negro" data-i="${i}">Cobrar</button></div>`).join('')
      || '<p class="suave">Nada pendiente. 🎉</p>';
    $$('#tb-nec [data-i]').forEach((b) => (b.onclick = () => cobrar(nec[b.dataset.i])));
    if (K.length) $('#tb-nec [data-k]').onclick = () => irA('pendientes');
    $('#tb-todos').onclick = () => irA('quien-pago');
    $('#tb-bajar').onclick = () => { const t = document.title; document.title = `Psico Studios - ${nombre(mes)} ${mes.slice(0, 4)}`; print(); document.title = t; };
    dona(fijas, sueltas);
    mesAMes(pedido, S, C);

    // ---- los días del mes
    const maxD = Math.max(...lista.map((x) => x.v), 0.01);
    $('#tb-dias').innerHTML = `<div class="tb-cal">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<small>${DIAS_CORTOS[d]}</small>`).join('')}${'<span></span>'.repeat(diaSemana(r.ini) - 1)}${lista.map((x, i) => (x.dom ? `<span class="dom">${i + 1}</span>`
      : `<button data-i="${i}" class="${x.v / maxD > 0.68 ? 'osc' : ''} ${x.d === hoy ? 'hoy' : ''}" style="background:rgba(31,79,184,${(x.h ? 0.14 + (x.v / maxD) * 0.86 : 0.05).toFixed(2)})" aria-label="${esc(fechaLarga(x.d))}: ${x.h} horas">${i + 1}</button>`)).join('')}</div>`;
    conGlobo('#tb-dias button', (el) => { const x = lista[el.dataset.i]; return [[x.h ? `${num(x.h)} h` : 'Vacío', `${fechaCorta(x.d)} · ${pct(x.v)} ocupado`]]; });
    $$('#tb-dias button').forEach((b) => (b.onclick = () => { sinGlobo(); verDia(lista[b.dataset.i].d); }));

    // ---- a qué hora se llena
    let dias = 0; for (let d = r.ini; d <= r.fin; d = sumarDias(d, 1)) if (diaSemana(d) !== 7) dias++;
    const hs = []; for (let h = Number(st.cfg.hora_apertura || 8); h < Number(st.cfg.hora_cierre || 21); h++) hs.push({ h, v: S.calor.filter((x) => x.hora === h).reduce((s, x) => s + x.horas, 0) / (dias * cons.length || 1) });
    const maxH = Math.max(...hs.map((x) => x.v), 0.01);
    $('#tb-horas').innerHTML = `<div class="tb-cols">${hs.map((x, i) => `<div class="tb-col ${x.v === maxH ? 'top' : ''}" tabindex="0" data-i="${i}" aria-label="${x.h} hs: ${pct(x.v)}"><span>${x.v === maxH ? pct(x.v) : ''}</span><i style="--a:${(x.v / maxH) * 100}%;--n:${i}"></i><small>${x.h}</small></div>`).join('')}</div>`;
    conGlobo('#tb-horas .tb-col', (el) => { const x = hs[el.dataset.i]; return [[pct(x.v), `de ${x.h} a ${x.h + 1} hs`]]; });

    // ---- consultorios
    const bloq = new Map((S.bloq_por_consultorio || []).map((x) => [x.consultorio_id, x.horas])), jornada = hs.length * dias;
    const cs = cons.map((c) => { const x = S.por_consultorio.find((y) => y.consultorio_id === c.id) || { horas: 0, horas_fijo: 0 }; return { c, h: x.horas, f: x.horas_fijo, v: x.horas / (jornada - (bloq.get(c.id) || 0) || 1) }; }).sort((a, b) => b.v - a.v);
    const maxC = Math.max(...cs.map((x) => x.v), 0.01);
    $('#tb-cons').innerHTML = `<div class="tb-filas">${cs.map((x, i) => `<div class="tb-fila" tabindex="0" data-i="${i}"><span>${esc(x.c.nombre)}</span><div><i style="--a:${(x.v / maxC) * 100}%;--n:${i}"></i></div><strong>${pct(x.v)}</strong></div>`).join('')}</div>`;
    conGlobo('#tb-cons .tb-fila', (el) => { const x = cs[el.dataset.i]; return [[`${num(x.h)} h`, x.c.nombre], [num(x.f), 'de fijo', FIJO], [num(x.h - x.f), 'flotantes', FLOTANTE]]; });

    // ---- próximos turnos y el espacio
    const ts = turnosDe(A, hoy, horaAR()).slice(0, 6);
    $('#tb-prox').innerHTML = ts.length ? ts.map((t, i) => `<button class="tb-turno" data-i="${i}"><span class="tb-cu"><strong>${t.fecha === hoy ? 'Hoy' : t.fecha === sumarDias(hoy, 1) ? 'Mañana' : `${DIAS_CORTOS[diaSemana(t.fecha)]} ${fechaCorta(t.fecha)}`}</strong>${esc(rangos(t.horas))}</span>
        <span class="tb-qu"><strong>${esc(t.nombre || 'Sin nombre')}</strong>${esc(cons.find((c) => c.id === t.consultorio_id)?.nombre || '')}</span><span class="pill ${t.pagado ? 'pill-ok' : 'pill-alerta'}">${t.pagado ? '✓ Pagado' : 'Falta pagar'}</span></button>`).join('')
      : '<p class="suave">No hay turnos en los próximos 7 días.</p>';
    $$('#tb-prox .tb-turno').forEach((b) => (b.onclick = () => verDia(ts[b.dataset.i].fecha)));
    filasHoy = A.filter((f) => f.fecha === hoy && !['liberado', 'solicitud'].includes(f.tipo));
    const sl = $('#tb-hora'); hora ??= Math.min(Number(sl.max), Math.max(Number(sl.min), horaAR())); sl.value = hora;
    const esp = () => { hora = Number(sl.value); espacio(cons, corto, diaSemana(hoy) === 7); };
    sl.oninput = esp; esp();

    // ---- entrada: los números suben (una sola vez por mes que se abre)
    if (nuevo && !quieto) {
      const t0 = performance.now(), els = $$('#tablero [data-sube]');
      const paso = (t) => {
        const k = 1 - (1 - Math.min(1, (t - t0) / 700)) ** 3;
        els.forEach((e) => { const n = Math.round(Number(e.dataset.sube) * k); e.textContent = 'pesos' in e.dataset ? pesos(n) : num(n) + (e.dataset.fin || ''); });
        if (k < 1 && els[0]?.isConnected) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    }
  }

  // ---- mes a mes: se completa después, para no demorar lo demás
  async function mesAMes(pedido, S, C) {
    const ms = [pedido]; while (ms.length < 6) ms.unshift(antesDe(ms[0]));
    let T, G;
    try {
      [T, G] = await Promise.all([Promise.all(ms.map((m, i) => (i === 5 ? S : i === 4 ? C : llamar('tablero', { p_desde: rango(m).ini, p_hasta: rango(m).fin })))),
        Promise.all(ms.map((m) => llamar('caja_del_mes', { p_periodo: m })))]);
    } catch { if (pedido === mes && $('#tb-meses')) $('#tb-meses').innerHTML = '<p class="suave">No se pudo cargar. Probá de nuevo en un rato.</p>'; return; }
    if (pedido !== mes || !$('#tb-meses')) return;
    let d = ms.map((m, i) => ({ m, sel: i === 5, nombre: mayus(nombre(m)), valor: T[i].valor, cobrado: T[i].cobrado, gastos: G[i].total_gastos, horas: T[i].horas, prof: T[i].n_profesionales, oc: T[i].horas / (capacidad(rango(m), T[i]) || 1) }));
    while (d.length > 2 && !d[0].horas && !d[0].cobrado) d.shift();   // los meses de antes de empezar no se muestran
    const corto = (n) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `$${Math.round(n / 1e3)} mil` : pesos(n));
    $('#tb-meses').innerHTML = barrasMes(d, corto);
    conGlobo('#tb-meses button', (e) => { const x = d[e.dataset.i]; return [[x.nombre, ''], [pesos(x.valor), 'alquilado'], [pesos(x.cobrado), 'cobrado'], [pesos(x.gastos), 'de gastos cargados']]; });
    $$('#tb-meses button').forEach((b) => (b.onclick = () => { sinGlobo(); if (d[b.dataset.i].m !== mes) { mes = d[b.dataset.i].m; pintar(); } }));
    $$('#tablero [data-mini]').forEach((el) => {
      const k = el.dataset.mini, max = Math.max(...d.map((x) => x[k]), 0.0001);
      el.innerHTML = d.map((x) => `<i class="${x.sel ? 'sel' : ''}" style="height:${Math.max(6, (x[k] / max) * 100)}%"></i>`).join('');
      el.setAttribute('role', 'img'); el.setAttribute('aria-label', d.map((x) => `${x.nombre}: ${k === 'oc' ? pct(x[k]) : num(x[k])}`).join(', '));
    });
  }

  // ---- línea acumulada: este mes contra el anterior
  function linea(a, b, hasta, na, nb) {
    const el = $('#tb-linea'), W = Math.max(280, el.clientWidth), H = 230, m = { i: 38, d: 44, a: 14, b: 24 };
    const n = Math.max(a.length, b.length), max = techo(Math.max(a.at(-1).total, b.at(-1).total, 1));
    const x = (d) => m.i + ((d - 1) / (n - 1)) * (W - m.i - m.d), y = (v) => m.a + (1 - v / max) * (H - m.a - m.b);
    const camino = (l) => l.map((p, i) => `${i ? 'L' : 'M'}${x(p.dia).toFixed(1)},${y(p.total).toFixed(1)}`).join('');
    const hecho = a.filter((p) => p.dia <= hasta), falta = a.filter((p) => p.dia >= hasta), fa = a.at(-1), fb = b.at(-1);
    // si las dos puntas quedan pegadas, se separan para que no se pisen los números
    let ya = y(fa.total), yb = y(fb.total); if (Math.abs(ya - yb) < 15) { const c = (ya + yb) / 2, s = ya <= yb ? 1 : -1; ya = c - 8 * s; yb = c + 8 * s; }
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${na}: ${fa.total} horas. ${nb}: ${fb.total} horas" tabindex="0">
      ${[0, 0.5, 1].map((k) => `<line x1="${m.i}" x2="${W - m.d}" y1="${y(max * k)}" y2="${y(max * k)}" class="g"/><text x="${m.i - 8}" y="${y(max * k) + 4}" text-anchor="end">${num(max * k)}</text>`).join('')}
      ${[1, 8, 15, 22, a.length].map((d) => `<text x="${x(d)}" y="${H - 6}" text-anchor="middle">${d}</text>`).join('')}
      <path d="${camino(b)}" class="tb-tr" pathLength="1" style="stroke:#8b94a8"/>
      ${hecho.length ? `<path d="${camino(hecho)}L${x(hecho.at(-1).dia)},${y(0)}L${x(1)},${y(0)}Z" style="fill:${FIJO};opacity:.1"/>` : ''}
      ${falta.length > 1 ? `<path d="${camino(falta)}" class="tb-tr" pathLength="1" style="stroke:${FIJO};opacity:.4"/>` : ''}
      ${hecho.length ? `<path d="${camino(hecho)}" class="tb-tr" pathLength="1" style="stroke:${FIJO}"/>` : ''}
      <circle cx="${x(fb.dia)}" cy="${y(fb.total)}" r="4" style="fill:#8b94a8"/><circle cx="${x(fa.dia)}" cy="${y(fa.total)}" r="4" style="fill:${FIJO}"/>
      <text x="${x(fb.dia) + 9}" y="${yb + 4}">${num(fb.total)}</text><text x="${x(fa.dia) + 9}" y="${ya + 4}" class="f">${num(fa.total)}</text>
      <line id="tb-cruz" y1="${m.a}" y2="${H - m.b}" class="cruz" visibility="hidden"/></svg>`;
    const svg = $('svg', el), cruz = $('#tb-cruz'); let d = Math.min(n, Math.max(1, hasta || 1));
    const ver = (ev) => {
      const q = svg.getBoundingClientRect();
      if (ev) d = Math.min(n, Math.max(1, Math.round(((ev.clientX - q.left - m.i) / (W - m.i - m.d)) * (n - 1)) + 1));
      cruz.setAttribute('x1', x(d)); cruz.setAttribute('x2', x(d)); cruz.setAttribute('visibility', 'visible');
      const pa = a[d - 1], pb = b[d - 1];
      globo(ev || { clientX: q.left + x(d), clientY: q.top + 30 }, svg, [[`Día ${d}`, ''], ...(pa ? [[`${num(pa.total)} h`, na, FIJO]] : []), ...(pb ? [[`${num(pb.total)} h`, nb, '#8b94a8']] : [])]);
    };
    const fuera = () => { cruz.setAttribute('visibility', 'hidden'); sinGlobo(); };
    svg.onpointermove = ver; svg.onpointerdown = ver; svg.onpointerleave = fuera; svg.onfocus = () => { if (svg.matches(':focus-visible')) ver(); }; svg.onblur = fuera;
    svg.onkeydown = (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); d = Math.min(n, Math.max(1, d + s)); ver(); } };
  }

  // ---- dona fijo / flotante
  function dona(f, s) {
    const t = f + s, R = 62, L = 2 * Math.PI * R, sep = f && s ? 3 : 0;
    const arco = (v, desde, color, k) => (v ? `<circle r="${R}" class="tb-arco" tabindex="0" data-k="${k}" style="stroke:${color}" stroke-dasharray="${Math.max(1, (v / t) * L - sep)} ${L}" stroke-dashoffset="${-(desde / t) * L}"/>` : '');
    const fila = (n, v, color) => `<li><i style="background:${color}"></i>${n}<strong>${num(v)} h</strong><span>${t ? pct(v / t) : '0%'}</span></li>`;
    $('#tb-dona').innerHTML = `<svg viewBox="-80 -80 160 160" width="190" height="190"><g transform="rotate(-90)">${t ? arco(f, 0, FIJO, 'f') + arco(s, f, FLOTANTE, 's') : `<circle r="${R}" class="tb-arco" style="stroke:#e3e7ef"/>`}</g>
      <text text-anchor="middle" y="4" class="n">${num(t)}</text><text text-anchor="middle" y="22">horas</text></svg><ul>${fila('Fijo', f, FIJO)}${fila('Flotante', s, FLOTANTE)}</ul>`;
    conGlobo('#tb-dona .tb-arco[data-k]', (e) => (e.dataset.k === 'f' ? [[`${num(f)} h`, 'de horario fijo', FIJO]] : [[`${num(s)} h`, 'flotantes', FLOTANTE]]));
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
    $('#tb-iso').innerHTML = `<svg viewBox="${(izq - 6).toFixed(0)} ${-Z - 12} ${(ancho + 12).toFixed(0)} ${((cols + filas) * (A + gap) * 0.5 + Z + 22).toFixed(0)}"><defs><radialGradient id="tb-luz"><stop offset="0" stop-color="#ffc865" stop-opacity=".75"/><stop offset="1" stop-color="#ffc865" stop-opacity="0"/></radialGradient></defs>${cuartos}</svg>`;
    const n = cons.filter(en).length;
    $('#tb-hora-t').textContent = cerrado ? 'Hoy es domingo: cerrado' : `${hora}:00 · ${n ? `${n} de ${cons.length} ocupados` : 'todos libres'}`;
    conGlobo('#tb-iso .cuarto', (el) => { const c = cons[el.dataset.i], f = en(c); return f ? [[c.nombre, ''], [f.nombre || 'Ocupado', `hasta las ${hastaCuando(f)}:00`]] : [[c.nombre, 'libre a esa hora']]; });
  }
  // Solo si cambia el ancho: en el celular la barra del navegador cambia el alto al deslizar
  let espera, ancho = innerWidth; addEventListener('resize', () => { if (innerWidth === ancho) return; ancho = innerWidth; clearTimeout(espera); espera = setTimeout(() => { if (dibujado && $('#tablero').offsetParent) pintar(); }, 250); });
  addEventListener('scroll', sinGlobo, { passive: true });
  return { pintar };
}
