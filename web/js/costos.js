// Panel → Cobros → "Costos y precio": cuánto cuesta cada hora alquilada, qué valor debería tener
// para que quede la ganancia que buscan, y qué pasa si cambia el precio o la cantidad de horas.
// Son cuentas, no IA: los mismos datos dan siempre el mismo resultado.

const redondear = (n) => Math.ceil(n / 100) * 100;

// gastos: lo cargado en la caja · extra: gastos que no están cargados · ganancia: lo que quieren que quede por mes
// impuestos: % de lo cobrado que se va en impuestos o comisiones
export function calcularCostos({ gastos = 0, extra = 0, ganancia = 0, impuestos = 0, horas = 0, facturado = 0, capacidad = 0 }) {
  const costos = gastos + extra, neto = 1 - Math.min(90, Math.max(0, impuestos)) / 100;
  const actual = horas ? facturado / horas : 0;
  const quedaCon = (precio, hs) => Math.round(precio * hs * neto - costos);
  const minimo = horas ? costos / (horas * neto) : null;
  const necesario = horas ? (costos + ganancia) / (horas * neto) : null;
  // Nunca propone bajar: si el precio de hoy alcanza, se mantiene
  const sube = necesario !== null && actual > 0 && necesario > actual;
  return {
    costos, actual, minimo, necesario, sube,
    sugerido: necesario === null ? null : sube ? redondear(necesario) : Math.round(actual),
    aumento: sube ? (necesario / actual - 1) * 100 : 0,
    queda: quedaCon(actual, horas), quedaCon,
    horasEquilibrio: actual ? Math.ceil(costos / (actual * neto)) : null,
    horasObjetivo: actual ? Math.ceil((costos + ganancia) / (actual * neto)) : null,
    ocupacion: capacidad ? (horas / capacidad) * 100 : null,
  };
}
// El mismo porcentaje de aumento aplicado a cada precio de la lista
export const precioNuevo = (valor, r) => (r.sube ? redondear(valor * (1 + r.aumento / 100)) : valor);

// Gastos por concepto contra el mes anterior
export function compararGastos(mes, anterior) {
  const suma = (l) => l.reduce((m, g) => m.set(g.concepto, (m.get(g.concepto) || 0) + g.importe), new Map());
  const a = suma(mes), b = suma(anterior);
  return [...new Set([...a.keys(), ...b.keys()])].map((concepto) => {
    const hoy = a.get(concepto) || 0, antes = b.get(concepto) || 0;
    return { concepto, hoy, antes, cambio: antes && hoy ? Math.round((hoy / antes - 1) * 100) : null };
  }).sort((x, y) => y.hoy - x.hoy || y.antes - x.antes);
}

const CLAVE = 'psico-costos-v1';
export function crearCostos({ $, esc, pesos, sb, st, hoyAR, sumarDias, diaSemana, errorEn, irA, demo }) {
  const mesAntes = (p) => sumarDias(`${p}-01`, -1).slice(0, 7);
  let sel = mesAntes(hoyAR().slice(0, 7));   // el último mes completo
  const metas = Object.assign({ extra: 0, ganancia: demo ? 1500000 : 0, impuestos: 0 }, leer());
  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch { return {}; } }
  const signo = (n) => (n < 0 ? `−${pesos(-n)}` : pesos(n));
  let datos = null;

  async function pintar() {
    const cont = $('#costos');
    cont.innerHTML = '<div class="cargando">Calculando…</div>';
    const ini = `${sel}-01`, fin = sumarDias(sumarDias(ini, 32).slice(0, 8) + '01', -1);
    const [c, a, r, fm, f] = await Promise.all([
      sb.rpc('caja_del_mes', { p_periodo: sel }), sb.rpc('caja_del_mes', { p_periodo: mesAntes(sel) }),
      sb.from('reservas').select('id, fecha, horas, precio_total, estado, origen').gte('fecha', ini).lte('fecha', fin).in('estado', ['pendiente', 'confirmada']),
      sb.rpc('fijos_del_mes', { p_periodo: sel }), sb.from('fijos').select('id, horas').eq('estado', 'activo'),
    ]);
    const error = [c, a, r, fm, f].find((x) => x.error)?.error;
    if (error) return errorEn(null, error);
    const rs = r.data.filter((x) => x.origen !== 'excel');   // la historia del Excel no tiene precios cobrados
    const hFijo = new Map(f.data.map((x) => [x.id, x.horas.length]));
    let dias = 0; for (let d = ini; d <= fin; d = sumarDias(d, 1)) if (diaSemana(d) !== 7) dias++;
    datos = {
      gastos: c.data.total_gastos, lista: c.data.gastos, listaAntes: a.data.gastos,
      horas: rs.reduce((t, x) => t + x.horas.length, 0) + fm.data.reduce((t, x) => t + (x.semanas || 0) * (hFijo.get(x.fijo_id) || 0), 0),
      facturado: rs.reduce((t, x) => t + x.precio_total, 0) + fm.data.reduce((t, x) => t + (x.debe || 0), 0),
      capacidad: dias * st.consultorios.filter((x) => x.activo).length * (Number(st.cfg.hora_cierre || 21) - Number(st.cfg.hora_apertura || 8)),
    };
    cont.innerHTML = `<div class="seccion-titulo"><h2>Costos y precio de la hora</h2><input type="month" id="co-mes" value="${sel}" aria-label="Mes" style="max-width:190px"></div>
      <div id="co-aviso"></div>
      <div class="kpis" id="co-kpis"></div>
      <div class="nu-grid">
        <article class="nu-card"><h3>Lo que hace falta saber</h3>
          <p class="suave chico">Cambialo y todo se recalcula. Queda guardado en este navegador.</p>
          <div class="campo"><label for="co-ganancia">¿Cuánto quieren que quede por mes? ($)</label><input id="co-ganancia" type="number" min="0" step="10000" value="${metas.ganancia || ''}" placeholder="0">
            <div class="ayuda">Después de pagar los gastos. Se reparte mitad y mitad.</div></div>
          <div class="campo"><label for="co-extra">Gastos que no están cargados ($)</label><input id="co-extra" type="number" min="0" step="1000" value="${metas.extra || ''}" placeholder="0">
            <div class="ayuda">Por ejemplo expensas o sueldos, si no los cargaron en la Caja.</div></div>
          <div class="campo"><label for="co-impuestos">Impuestos y comisiones (% de lo cobrado)</label><input id="co-impuestos" type="number" min="0" max="90" step="0.5" value="${metas.impuestos || ''}" placeholder="0"></div>
        </article>
        <article class="nu-card" id="co-sugerencia" aria-live="polite"></article>
        <article class="nu-card nu-ancha"><h3>¿Qué pasa si…?</h3><div id="co-escenarios"></div></article>
        <article class="nu-card nu-ancha"><h3>En qué se va la plata</h3><div id="co-gastos"></div></article>
      </div>`;
    $('#co-mes').onchange = (e) => { if (e.target.value) { sel = e.target.value; pintar(); } };
    for (const k of ['ganancia', 'extra', 'impuestos']) $(`#co-${k}`).oninput = (e) => {
      metas[k] = Math.max(0, Number(e.target.value) || 0);
      try { localStorage.setItem(CLAVE, JSON.stringify(metas)); } catch { /* sin almacenamiento */ }
      calcular();
    };
    pintarGastos(); calcular();
  }

  function calcular() {
    const r = calcularCostos({ ...datos, ...metas }), h = datos.horas;
    const avisos = [];
    if (sel >= hoyAR().slice(0, 7)) avisos.push('Este mes todavía no terminó: conviene mirar un mes completo.');
    if (!datos.gastos) avisos.push('No hay gastos cargados en este mes. Cargalos en <button type="button" class="link" id="co-ir-caja">Caja del mes</button> para que el cálculo sirva.');
    $('#co-aviso').innerHTML = avisos.map((x) => `<p class="aviso aviso-alerta chico">${x}</p>`).join('');
    const ir = $('#co-ir-caja'); if (ir) ir.onclick = () => irA('caja');
    const kpi = (t, v, d) => `<div class="kpi"><div class="t">${t}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
    $('#co-kpis').innerHTML = kpi('Gastos del mes', pesos(r.costos), metas.extra ? `Cargados ${pesos(datos.gastos)} + ${pesos(metas.extra)}` : 'Lo cargado en la Caja')
      + kpi('Horas alquiladas', h, r.ocupacion === null ? '' : `${Math.round(r.ocupacion)}% de las horas disponibles`)
      + kpi('Cada hora les cuesta', r.minimo === null ? '—' : pesos(Math.round(r.minimo)), 'Por debajo de esto, pierden plata')
      + kpi('Cobran en promedio', h ? pesos(Math.round(r.actual)) : '—', 'Fijos y por horas juntos')
      + kpi('Queda en el mes', signo(r.queda), 'Si se cobra todo lo facturado');
    const s = $('#co-sugerencia');
    if (!h || !r.actual) { s.innerHTML = '<h3>Precio sugerido</h3><p class="suave">No hubo horas alquiladas en este mes: elegí otro.</p>'; $('#co-escenarios').innerHTML = ''; return; }
    const faltan = r.horasObjetivo - h, pct = Math.round(r.aumento);
    const texto = !r.sube
      ? `<p><strong>No hace falta subir.</strong> Con ${h} horas al precio de hoy ${metas.ganancia ? 'llegan a la ganancia que buscan' : 'cubren los gastos'} y quedan ${signo(r.queda)}.</p>
         ${metas.ganancia ? '' : '<p class="aviso aviso-info chico">Poné cuánto quieren que quede por mes para ver si el precio alcanza.</p>'}`
      : `<p>Para que queden <strong>${pesos(metas.ganancia)}</strong> con las mismas ${h} horas, la hora tendría que subir <strong>${pct < 1 ? 'menos de 1' : pct}%</strong>.</p>
         <p>${h * 1.0 + faltan <= datos.capacidad ? `La otra forma es <strong>no tocar el precio y alquilar ${faltan} horas más</strong> por mes (unas ${Math.ceil(faltan / 4.3)} por semana).` : 'Solo con más horas no alcanza: harían falta más de las que hay.'}</p>
         ${pct > 15 ? '<p class="aviso aviso-alerta chico">Es un salto grande para hacerlo de una vez: se puede subir en dos pasos, o subir una parte y llenar más horas.</p>' : ''}`;
    const filas = [['suelta', 'manana', 'Por horas · mañana'], ['suelta', 'tarde', 'Por horas · tarde'], ['fijo', 'manana', 'Fijo · mañana'], ['fijo', 'tarde', 'Fijo · tarde']]
      .map(([m, fr, t]) => [t, st.precios.filter((p) => p.modalidad === m && p.franja === fr && p.vigente_desde <= hoyAR()).sort((x, y) => (x.vigente_desde < y.vigente_desde ? 1 : -1))[0]?.valor]).filter((x) => x[1]);
    s.innerHTML = `<h3>Precio sugerido</h3><div class="co-precio">${pesos(r.sugerido)} <small>la hora, en promedio</small></div>${texto}
      <table class="tabla"><thead><tr><th>Valor de la hora</th><th>Hoy</th><th>Sugerido</th></tr></thead><tbody>
      ${filas.map(([t, v]) => `<tr><td>${t}</td><td>${pesos(v)}</td><td><strong>${pesos(precioNuevo(v, r))}</strong></td></tr>`).join('')}</tbody></table>
      <p class="suave chico" style="margin:.6em 0 0">Es una sugerencia: no cambia ningún precio. Antes de subir, comparen con otros consultorios de la zona.</p>`;
    const esc2 = [['Sigue todo igual', r.actual, h], ['Mismo precio y pierden 10% de las horas', r.actual, Math.round(h * 0.9)], ['Mismo precio y suman 20% de horas', r.actual, Math.round(h * 1.2)],
      ...(r.sube ? [['Suben al sugerido y no se va nadie', r.sugerido, h], ['Suben al sugerido y pierden 10% de las horas', r.sugerido, Math.round(h * 0.9)]] : [])];
    $('#co-escenarios').innerHTML = `<div class="co-tabla"><table class="tabla"><thead><tr><th>Situación</th><th>Hora</th><th>Horas</th><th>Queda en el mes</th></tr></thead><tbody>
      ${esc2.map(([t, p, hs]) => { const q = r.quedaCon(p, hs); return `<tr><td>${t}</td><td>${pesos(Math.round(p))}</td><td>${hs}</td><td><strong style="color:${q < 0 ? 'var(--error)' : 'inherit'}">${signo(q)}</strong></td></tr>`; }).join('')}</tbody></table></div>
      <p class="suave chico" style="margin:.6em 0 0">Para no perder plata alcanzan <strong>${r.horasEquilibrio} horas</strong> por mes al precio de hoy. Toma los gastos como fijos: no suben con más horas.</p>`;
  }

  function pintarGastos() {
    const filas = compararGastos(datos.lista, datos.listaAntes);
    $('#co-gastos').innerHTML = filas.length ? `<div class="co-tabla"><table class="tabla"><thead><tr><th>Concepto</th><th>Este mes</th><th>Mes anterior</th><th>Cambio</th></tr></thead><tbody>
      ${filas.map((x) => `<tr><td>${esc(x.concepto)}</td><td>${x.hoy ? pesos(x.hoy) : '<span class="suave">Sin cargar</span>'}</td><td>${x.antes ? pesos(x.antes) : '—'}</td>
        <td>${x.cambio === null ? '—' : x.cambio > 0 ? `<strong style="color:var(--error)">↑ ${x.cambio}%</strong>` : x.cambio < 0 ? `↓ ${-x.cambio}%` : 'Igual'}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="suave">Todavía no hay gastos cargados.</p>';
  }
  return { pintar };
}
