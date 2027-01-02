// Gráfico "horas día por día" en puntos o en barras 3D, y las barras de mes a mes.
const num = (n) => n.toLocaleString('es-AR');

// Cuántas horas vale cada punto para que la columna más alta entre
export const horasPorPunto = (max, tope = 14) => [1, 2, 5, 10, 20, 50].find((k) => max / k <= tope) || Math.ceil(max / tope);

// dias: [{ d, h, dom }] · hasta: cuántos ya pasaron (con hoy incluido)
export function columnas(dias, { W, hasta, hoyI, modo, color }) {
  const H = 236, izq = 4, aba = 24, arr = 26, paso = (W - izq * 2 - (modo === '3d' ? 8 : 0)) / dias.length, max = Math.max(1, ...dias.map((x) => x.h)), base = H - aba;
  const k = horasPorPunto(max), filas = Math.ceil(max / k), alto = Math.min(paso, (base - arr) / filas), r = Math.max(2, Math.min(5.5, alto / 2 - 1.1, paso / 2 - 1));
  const marcas = dias.map((x, i) => {
    const cx = izq + paso * (i + 0.5), fut = i >= hasta; let s = '';
    if (modo === 'puntos') {
      const n = x.h ? Math.max(1, Math.round(x.h / k)) : 0;
      for (let j = 0; j < n; j++) s += `<circle cx="${cx.toFixed(1)}" cy="${(base - 8 - j * alto).toFixed(1)}" r="${(fut ? r - 0.7 : r).toFixed(1)}" style="--n:${i}" ${fut ? `fill="none" stroke="${color}" stroke-width="1.4"` : `fill="${color}"`}/>`;
    } else if (x.h) {
      const w = Math.min(18, paso * 0.56), p = Math.min(7, w * 0.45), h = (x.h / max) * (base - arr - 10), a = cx - w / 2 - p / 2, y = base - 2 - h, f = (v) => v.toFixed(1);
      const c = fut ? ['#dbe4f7', '#c3d1ef', '#eef3fc'] : ['#1f4fb8', '#163a8a', '#5f86d6'];
      s = `<g class="torre" style="--n:${i}" stroke="#fff" stroke-width=".6"><rect x="${f(a)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c[0]}"/><path d="M${f(a + w)} ${f(y)}l${f(p)} ${f(-p * 0.7)}v${f(h)}l${f(-p)} ${f(p * 0.7)}z" fill="${c[1]}"/><path d="M${f(a)} ${f(y)}l${f(p)} ${f(-p * 0.7)}h${f(w)}l${f(-p)} ${f(p * 0.7)}z" fill="${c[2]}"/></g>`;
    }
    const n = i + 1, rot = n === 1 || n % 7 === 1 ? `<text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${n}</text>` : '';
    return `<g class="tb-dia" tabindex="0" role="button" data-i="${i}" aria-label="Día ${n}: ${num(x.h)} horas"><rect class="zona" x="${(izq + paso * i).toFixed(1)}" y="${arr - 6}" width="${paso.toFixed(1)}" height="${base - arr + 8}" rx="5"/>${s}</g>${rot}`;
  }).join('');
  const xh = izq + paso * (hoyI + 1), der = xh > W - 60;
  const ahora = hoyI >= 0 ? `<line x1="${xh.toFixed(1)}" x2="${xh.toFixed(1)}" y1="20" y2="${base}" class="ahora"/><rect x="${(der ? xh - 42 : xh).toFixed(1)}" y="2" width="42" height="19" rx="9.5" class="ahora-f"/><text x="${(der ? xh - 21 : xh + 21).toFixed(1)}" y="16" text-anchor="middle" class="ahora-t">Hoy</text>` : '';
  return { k, svg: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><line x1="0" x2="${W}" y1="${base}" y2="${base}" class="g"/>${marcas}${ahora}</svg>` };
}

// El día más vacío de los próximos 14 (sin hoy ni domingos)
export function diaVacio(dias, hoy, tope) {
  const l = dias.filter((x) => x.d > hoy && x.d <= tope && !x.dom);
  return l.length ? l.reduce((a, x) => (x.h < a.h ? x : a)) : null;
}

// Barras de mes a mes: el contorno es lo alquilado y el relleno lo cobrado
export function barrasMes(ms, corto) {
  const max = Math.max(1, ...ms.flatMap((m) => [m.valor, m.cobrado]));
  return `<div class="tb-meses">${ms.map((m, i) => `<button data-i="${i}" class="${m.sel ? 'sel' : ''}" aria-label="${m.nombre}"><strong>${corto(m.valor)}</strong><span style="--a:${(m.valor / max) * 100}%"><i style="--b:${(m.cobrado / max) * 100}%;--n:${i}"></i></span><small>${m.nombre.slice(0, 3)}</small></button>`).join('')}</div>`;
}
