// Panel → Inicio → "El mes": cómo va el negocio. La otra hoja, "Hoy", está en hoja-hoy.js. Usa las mismas cuentas que "Números" (función tablero de la base).
// Por ahora solo se ve en la demo.
import { barrasMes, columnas, diaVacio } from './tablero-horas.js';
import { frasco, monedasDe } from './tablero-dibujos.js';
import { FIJO, FLOTANTE, activarCielo, alCambiarAncho, conGlobo, encabezado, globo, num, pct, quieto, sinGlobo, subirNumeros } from './hoja-comun.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mayus = (t) => t[0].toUpperCase() + t.slice(1);

// Horas acumuladas día por día de un mes: [{ dia, total }]
export function acumular(porFecha, ini, fin) {
  const m = new Map(porFecha.map((x) => [x.fecha, x.horas])), dias = Number(fin.slice(8));
  let total = 0;
  return Array.from({ length: dias }, (_, i) => { const dia = i + 1; total += m.get(`${ini.slice(0, 8)}${String(dia).padStart(2, '0')}`) || 0; return { dia, total }; });
}
// Máximo redondo para el eje
export function techo(n) { const p = 10 ** Math.floor(Math.log10(Math.max(n, 1))); return [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= n) || 10; }

// Lo que falta para la meta, en plata, en horas y por día que queda (sin domingos)
export function paraLaMeta({ meta, valor, cobrado = 0, horas, diasQuedan }) {
  const falta = Math.max(0, meta - Math.max(valor, cobrado)), hs = falta && horas ? Math.ceil(falta / (valor / horas)) : 0;
  return { falta, horas: hs, porDia: hs && diasQuedan ? Math.ceil(hs / diasQuedan) : 0 };
}

// A este ritmo, en cuánto cierra el mes. Antes del día 8 no se arriesga: con tan pocos días da cualquier cosa.
// Nunca menos que lo que ya está reservado.
export function proyeccion({ dia, valor, horasHastaHoy, horas, habilesPasados, habiles }) {
  if (dia < 8 || !horas || !habilesPasados) return null;
  return Math.round(Math.max(valor, (horasHastaHoy / habilesPasados) * habiles * (valor / horas)));
}
// Lo que queda después de los gastos, mitad y mitad
export function limpio(cobrado, gastos) { const queda = cobrado - gastos; return { queda, mitad: Math.round(queda / 2), parte: cobrado > 0 ? Math.min(1, gastos / cobrado) : gastos ? 1 : 0 }; }

export function crearTablero({ $, $$, esc, pesos, rangos, fechaCorta, fechaLarga, DIAS_CORTOS, diaSemana, sumarDias, hoyAR, horaAR, st, llamar, capacidad, sb, irA, verDia, ofrecer, errorEn }) {
  let vista = 'puntos', mes = null, dibujado = null;
  const rango = (m) => ({ ini: `${m}-01`, fin: sumarDias(`${sumarDias(`${m}-01`, 32).slice(0, 7)}-01`, -1) });
  const antesDe = (m) => sumarDias(`${m}-01`, -1).slice(0, 7), despuesDe = (m) => sumarDias(`${m}-01`, 32).slice(0, 7);
  const nombre = (m) => MESES[Number(m.slice(5)) - 1];

  async function pintar() {
    const hoy = hoyAR(); mes ||= hoy.slice(0, 7);
    const pedido = mes, r = rango(mes), ra = rango(antesDe(mes)), cont = $('#tablero');
    if (!dibujado) cont.innerHTML = '<div class="cargando">Calculando…</div>'; else cont.classList.add('tb-espera');
    let S, C, G, V, A;
    try {
      [S, C, G, V, A] = await Promise.all([llamar('tablero', { p_desde: r.ini, p_hasta: r.fin }), llamar('tablero', { p_desde: ra.ini, p_hasta: ra.fin }),
        llamar('caja_del_mes', { p_periodo: mes }), llamar('vista_ejecutiva', { p_desde: r.ini, p_hasta: r.fin }), llamar('profesionales_accion', {})]);
    } catch (err) { cont.classList.remove('tb-espera'); return errorEn(null, err); }
    if (pedido !== mes) return;   // mientras cargaba eligió otro mes
    const nuevo = dibujado !== mes; dibujado = mes;
    cont.classList.remove('tb-espera'); cont.classList.toggle('tb-entra', nuevo && !quieto());
    const enCurso = mes === hoy.slice(0, 7), futuro = mes > hoy.slice(0, 7), prev = nombre(antesDe(mes));
    const oc = S.horas / (capacidad(r, S) || 1), ocC = C.horas / (capacidad(ra, C) || 1);
    // Con el mes sin terminar no se compara contra un mes completo: se dice en cuánto cerró el anterior
    const contra = (a, b, fmt, puntos) => {
      if (enCurso || futuro || !b) return b ? `${mayus(prev)} cerró en ${fmt(b)}` : `Sin datos de ${prev}`;
      const d = Math.round(puntos ? (a - b) * 100 : (a / b - 1) * 100);
      return d ? `<span class="${d > 0 ? 'sube' : 'baja'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${puntos ? (Math.abs(d) === 1 ? ' punto' : ' puntos') : '%'}</span> contra ${prev}` : `Igual que ${prev}`;
    };
    const fijas = S.por_tipo.fijo || 0, sueltas = S.por_tipo.suelta || 0, deMas = S.cobrado > S.valor;   // puede entrar plata de otros meses
    const cons = st.consultorios.filter((c) => c.activo);

    // ---- meta: el objetivo de cobros de Precios y ajustes o, si no hay, lo que se alquiló el mes anterior
    const propia = Number(st.cfg.objetivo_mensual) || 0, meta = propia || C.valor || S.valor || 0;
    let quedan = 0; if (enCurso) for (let d = hoy; d <= r.fin; d = sumarDias(d, 1)) if (diaSemana(d) !== 7) quedan++;
    const pm = paraLaMeta({ meta, valor: S.valor, cobrado: S.cobrado, horas: S.horas, diasQuedan: quedan }), mo = monedasDe(S.valor, S.cobrado, meta);
    const fraseMeta = !meta ? 'Poné una meta para ver cuánto falta.' : !pm.falta ? (S.cobrado >= meta ? '<strong>¡Meta cumplida!</strong>' : 'Con lo alquilado llegás. <strong>Falta cobrarlo.</strong>')
      : !enCurso ? `${futuro ? 'Faltan' : 'Faltaron'} <strong>${pesos(pm.falta)}</strong>.` : `Faltan <strong>${pesos(pm.falta)}</strong>${pm.horas ? `: unas ${num(pm.horas)} horas más${pm.porDia ? `, ${pm.porDia} por día` : ''}` : ''}.`;
    let hab = 0, habP = 0; for (let d = r.ini; d <= r.fin; d = sumarDias(d, 1)) if (diaSemana(d) !== 7) { hab++; if (d <= hoy) habP++; }
    const cierra = enCurso ? proyeccion({ dia: Number(hoy.slice(8)), valor: S.valor, horas: S.horas, horasHastaHoy: S.por_fecha.filter((x) => x.fecha <= hoy).reduce((s, x) => s + x.horas, 0), habilesPasados: habP, habiles: hab }) : null;
    const precio = S.horas ? S.valor / S.horas : 0, precioC = C.horas ? C.valor / C.horas : 0;

    // ---- lo que queda limpio
    const L = limpio(S.cobrado, G.total_gastos), signo = (n) => (n < 0 ? `−${pesos(-n)}` : pesos(n)), socios = G.quienes?.length === 2 ? G.quienes : ['Cada mitad', 'Cada mitad'];
    const porConcepto = [...G.gastos.reduce((m, g) => m.set(g.concepto, (m.get(g.concepto) || 0) + g.importe), new Map())].sort((a, b) => b[1] - a[1]);
    const tarjetaLimpio = `<article class="tb-card tb-tipos tb-limpio"><h3>Lo que queda limpio</h3><p>Lo cobrado menos los gastos${enCurso ? ', hasta hoy' : ''}</p>${G.total_gastos ? `<div class="tb-v">${signo(L.queda)}</div>
        <div class="tb-parte" role="img" aria-label="${pct(L.parte)} de lo cobrado se fue en gastos"><i style="--a:${L.parte * 100}%"></i></div>
        <ul class="tb-cuenta"><li>Cobrado<strong>${pesos(S.cobrado)}</strong></li><li><i style="background:#8b94a8"></i>Gastos<strong>${pesos(G.total_gastos)}</strong></li><li><i style="background:${FIJO}"></i>Queda<strong>${signo(L.queda)}</strong></li></ul>
        <div class="tb-socios">${socios.map((n) => `<div><small>${esc(n)}</small><strong>${signo(L.mitad)}</strong></div>`).join('')}</div>
        <p>${porConcepto.slice(0, 2).map(([c, v]) => `${esc(c)} ${pesos(v)}`).join(' · ')}${porConcepto.length > 2 ? ` y ${porConcepto.length - 2} más` : ''}</p>`
      : `<p class="tb-vacio"><strong>No hay gastos cargados en ${nombre(mes)}.</strong> Hasta que los carguen, no se puede saber cuánto queda: lo cobrado (${pesos(S.cobrado)}) no es ganancia.</p>`}<button class="tb-negro" id="tb-gastos">${G.total_gastos ? 'Ver la caja' : 'Cargar gastos'}</button></article>`;
    const origen = [['web', 'La web'], ['panel', 'Cargadas por ustedes'], ['asistente', 'WhatsApp']].map(([k, n]) => ({ n, v: V.origen?.[k] || 0 })), maxO = Math.max(...origen.map((x) => x.v), 1);
    const top = S.ranking.slice(0, 6), maxT = Math.max(...top.map((x) => x.horas), 1), ido = A.inactivos.slice(0, 4);
    const fila = (n, v, m, t, i) => `<div class="tb-fila"><span>${esc(n)}</span><div><i style="--a:${(v / m) * 100}%;--n:${i}"></i></div><strong>${t}</strong></div>`;

    cont.innerHTML = `
      ${encabezado({ hora: horaAR(), arriba: 'Cómo va el negocio', titulo: `${mayus(nombre(mes))} ${mes.slice(0, 4)}`,
        frase: cierra ? `A este ritmo cierra en <strong>${pesos(cierra)}</strong>.` : enCurso ? 'Cuenta lo que ya pasó y lo que ya está reservado.' : futuro ? 'Todavía no empezó: muestra lo ya reservado.' : 'Mes cerrado.',
        botones: `<div class="tb-nav"><button class="btn btn-borde btn-chico" id="tb-ant" aria-label="Mes anterior">◀</button><button class="btn btn-borde btn-chico" id="tb-hoy" ${enCurso ? 'disabled' : ''}>Este mes</button><button class="btn btn-borde btn-chico" id="tb-sig" aria-label="Mes siguiente">▶</button><button class="btn btn-borde btn-chico" id="tb-bajar">Bajar informe</button></div>` })}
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
        <article class="tb-card tb-kpi"><h3>Precio por hora</h3><div class="tb-v" data-sube="${Math.round(precio)}" data-pesos>${pesos(precio)}</div><p>${precioC ? `${mayus(prev)}: ${pesos(precioC)}` : 'Promedio de fijos y flotantes'}</p><div class="tb-mini" data-mini="precio"></div></article>

        <article class="tb-card tb-ancha"><div class="tb-cab"><div><h3>Horas día por día</h3><p id="tb-vamos">Horas alquiladas en ${nombre(mes)}</p></div>
          <div class="tb-vistas" role="group" aria-label="Cómo verlo">${[['puntos', 'Puntos'], ['3d', '3D'], ['linea', 'Comparar']].map(([k, t]) => `<button data-v="${k}" aria-pressed="${vista === k}">${t}</button>`).join('')}</div></div>
          <div class="tb-ley" id="tb-ley"></div><div id="tb-linea"></div><div class="tb-aviso oculto" id="tb-aviso"></div></article>
        ${tarjetaLimpio}
        <article class="tb-card tb-ancha"><h3>Mes a mes</h3><p>El contorno es lo alquilado; el relleno, lo cobrado. Tocá un mes para abrirlo.</p><div id="tb-meses"><div class="cargando">Calculando…</div></div></article>
        <article class="tb-card tb-tipos"><h3>Fijo y flotante</h3><p>De las horas del mes</p><div id="tb-dona"></div></article>

        <article class="tb-card tb-tercio"><h3>Los días del mes</h3><p>Más oscuro, más lleno. Tocá uno para ver su agenda.</p><div id="tb-dias"></div></article>
        <article class="tb-card tb-tercio"><h3>¿A qué hora se llena?</h3><p>Consultorios ocupados, promedio del mes</p><div id="tb-horas"></div></article>
        <article class="tb-card tb-tercio"><h3>Consultorios</h3><p>Horas ocupadas sobre las disponibles</p><div id="tb-cons"></div></article>

        <article class="tb-card tb-tercio"><h3>Quiénes alquilan más</h3><p>Horas en ${nombre(mes)}</p><div class="tb-filas">${top.length ? top.map((x, i) => fila(x.nombre || 'Sin nombre', x.horas, maxT, `${num(x.horas)} h`, i)).join('') : '<p class="suave">Nadie todavía.</p>'}</div></article>
        <article class="tb-card tb-tercio"><h3>Dejaron de venir</h3><p>Venían seguido y hace 4 semanas o más que no</p><div id="tb-ido">${ido.length ? ido.map((x, i) => `<div class="tb-persona"><p><strong>${esc(x.nombre)}</strong>Última vez: ${fechaCorta(x.ultima)}</p><button class="tb-link" data-i="${i}">Escribirle</button></div>`).join('') : '<p class="tb-vacio">Nadie. Los que vienen seguido, siguen viniendo.</p>'}</div></article>
        <article class="tb-card tb-tercio"><h3>De dónde vienen</h3><p>Reservas nuevas que entraron en el mes</p><div class="tb-filas">${origen.map((x, i) => fila(x.n, x.v, maxO, num(x.v), i)).join('')}</div></article>
      </div>
      <p class="tb-mas"><button class="btn btn-borde" id="tb-mas">Ver más detalle</button></p>`;

    $('#tb-ant').onclick = () => { mes = antesDe(mes); pintar(); };
    $('#tb-sig').onclick = () => { mes = despuesDe(mes); pintar(); };
    $('#tb-hoy').onclick = () => { mes = null; pintar(); };
    const fm = $('#tb-meta-f'), vm = $('#tb-meta-v');
    $('#tb-meta-ed').onclick = () => { fm.classList.toggle('oculto'); if (!fm.classList.contains('oculto')) vm.select(); };
    fm.onsubmit = async (e) => {
      e.preventDefault();
      const v = String(Number(vm.value.replace(/\D/g, '')) || 0);   // 0 = sin objetivo: se compara con el mes anterior
      const { data, error } = await sb.from('config').update({ valor: v }).eq('clave', 'objetivo_mensual').select();
      if (error || !data?.length) return errorEn(null, error || { message: 'NO_AUTORIZADO' });
      st.cfg.objetivo_mensual = v; pintar();
    };
    activarCielo(cont);
    $('#tb-gastos').onclick = () => irA('caja');
    $('#tb-mas').onclick = () => { irA('numeros'); scrollTo(0, 0); };
    $$('#tb-ido [data-i]').forEach((b) => (b.onclick = () => { const x = ido[b.dataset.i]; ofrecer({ titulo: `Mensaje para ${x.nombre}`, texto: `¡Hola ${x.nombre.split(' ')[0]}! Hace un tiempo que no te vemos por Psico Studios. ¿Querés que te guardemos algún horario?`, para: x }); }));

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

    if (nuevo) subirNumeros(cont, pesos);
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
    let d = ms.map((m, i) => ({ m, sel: i === 5, nombre: mayus(nombre(m)), valor: T[i].valor, cobrado: T[i].cobrado, gastos: G[i].total_gastos, horas: T[i].horas, prof: T[i].n_profesionales, precio: T[i].horas ? T[i].valor / T[i].horas : 0, oc: T[i].horas / (capacidad(rango(m), T[i]) || 1) }));
    while (d.length > 2 && !d[0].horas && !d[0].cobrado) d.shift();   // los meses de antes de empezar no se muestran
    const corto = (n) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `$${Math.round(n / 1e3)} mil` : pesos(n));
    $('#tb-meses').innerHTML = barrasMes(d, corto);
    conGlobo('#tb-meses button', (e) => { const x = d[e.dataset.i]; return [[x.nombre, ''], [pesos(x.valor), 'alquilado'], [pesos(x.cobrado), 'cobrado'], [pesos(x.gastos), 'de gastos cargados']]; });
    $$('#tb-meses button').forEach((b) => (b.onclick = () => { sinGlobo(); if (d[b.dataset.i].m !== mes) { mes = d[b.dataset.i].m; pintar(); } }));
    $$('#tablero [data-mini]').forEach((el) => {
      const k = el.dataset.mini, max = Math.max(...d.map((x) => x[k]), 0.0001);
      el.innerHTML = d.map((x) => `<i class="${x.sel ? 'sel' : ''}" style="height:${Math.max(6, (x[k] / max) * 100)}%"></i>`).join('');
      el.setAttribute('role', 'img'); el.setAttribute('aria-label', d.map((x) => `${x.nombre}: ${k === 'oc' ? pct(x[k]) : k === 'precio' ? pesos(x[k]) : num(x[k])}`).join(', '));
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

  alCambiarAncho($('#tablero'), () => pintar());
  return { pintar };
}
