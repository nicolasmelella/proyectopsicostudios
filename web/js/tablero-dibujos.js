// Dibujos del tablero: la ciudad del saludo y el frasco de la meta.
export const momentoDe = (h) => (h >= 6 && h < 17 ? 'dia' : h >= 17 && h < 20 ? 'tarde' : 'noche');
export const saludoDe = (h) => (h >= 6 && h < 13 ? 'Buen día' : h >= 13 && h < 20 ? 'Buenas tardes' : 'Buenas noches');

// Números fijos "al azar": el dibujo sale siempre igual
const azar = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export function ciudad() {
  const edificios = (desde, semilla, base, alto, clase) => {
    let s = '', x = desde, i = semilla;
    while (x < 620) {
      const w = 26 + azar(i) * 26, h = base + azar(i + 50) * alto;
      s += `<rect class="${clase}" x="${x.toFixed(0)}" y="${(170 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}"/>`;
      if (clase === 'e2') for (let a = x + 6; a < x + w - 7; a += 9) for (let b = 178 - h; b < 162; b += 12) if (azar(a * 3 + b) > 0.45) s += `<rect class="v" x="${a.toFixed(0)}" y="${b.toFixed(0)}" width="4" height="6"/>`;
      x += w + 2; i++;
    }
    return s;
  };
  const estrellas = Array.from({ length: 34 }, (_, i) => `<circle class="es" cx="${(azar(i + 200) * 600).toFixed(0)}" cy="${(azar(i + 300) * 85).toFixed(0)}" r="${(0.7 + azar(i + 400)).toFixed(1)}"/>`).join('');
  return `<svg class="tb-ciudad" viewBox="0 0 600 170" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${estrellas}
    <circle class="sol" cx="470" cy="44" r="20"/><path class="luna" d="M474 22a18 18 0 1 0 15 27a15 15 0 0 1-15-27z"/>
    ${edificios(-10, 1, 40, 52, 'e1')}${edificios(-20, 30, 18, 42, 'e2')}
    <path class="ob" d="M372 170V58l8-16 8 16v112z"/></svg>`;
}

// Cuántas monedas van: llenas (cobrado) y vacías (lo alquilado que todavía no se cobró)
export const MONEDAS = 60;
export function monedasDe(alquilado, cobrado, meta) {
  const n = (v) => Math.min(MONEDAS, v > 0 ? Math.max(1, Math.round((v / (meta || 1)) * MONEDAS)) : 0);
  const llenas = n(cobrado);
  return { llenas, vacias: Math.max(0, n(alquilado) - llenas) };
}
export function frasco({ llenas, vacias }, etiqueta) {
  const porFila = 5;
  const monedas = Array.from({ length: llenas + vacias }, (_, i) => {
    const fila = Math.floor(i / porFila), x = 34 + (i % porFila) * 20.5 + (fila % 2 ? 5 : -2) + (azar(i) - 0.5) * 5, y = 184 - fila * 11.6 + (azar(i + 90) - 0.5) * 3, g = (azar(i + 40) - 0.5) * 26;
    return `<g class="mo ${i < llenas ? 'll' : 'va'}" style="--n:${i}"><g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${g.toFixed(0)})"><ellipse class="c" cy="3" rx="11" ry="6"/><ellipse class="t" rx="11" ry="6"/><ellipse class="b" rx="7" ry="3.4"/></g></g>`;
  }).join('');
  return `<svg class="tb-frasco" viewBox="0 0 150 208" role="img" aria-label="${etiqueta}">
    <path class="vi" d="M34 22c0 14-20 16-20 36v124c0 12 8 20 20 20h82c12 0 20-8 20-20V58c0-20-20-22-20-36z"/>${monedas}
    <path class="br" d="M25 62v112"/><rect class="ta" x="28" y="8" width="94" height="15" rx="5"/></svg>`;
}
