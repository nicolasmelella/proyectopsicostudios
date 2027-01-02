// Lo que comparten las dos hojas de Inicio, "Día a día" y "El negocio": el saludo con la ciudad, el detalle al tocar y la entrada.
import { ciudad, momentoDe } from './tablero-dibujos.js';

export const FIJO = '#1f4fb8', FLOTANTE = '#d8578f';   // par validado para daltonismo; el azul es fijo y el rosa flotante, como en Mi espacio
export const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const num = (n) => n.toLocaleString('es-AR');
export const pct = (x) => `${Math.round(x * 100)}%`;

// ---- detalle al pasar el mouse, tocar o llegar con el teclado
function caja() {
  let g = document.getElementById('tb-globo');
  if (!g) { g = document.createElement('div'); g.id = 'tb-globo'; g.className = 'tb-globo oculto'; g.setAttribute('role', 'status'); document.body.append(g); addEventListener('scroll', sinGlobo, { passive: true }); }
  return g;
}
export function globo(ev, el, partes) {
  const g = caja(); g.textContent = '';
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
export const sinGlobo = () => document.getElementById('tb-globo')?.classList.add('oculto');
export function conGlobo(sel, partes) {
  document.querySelectorAll(sel).forEach((el) => {
    const ver = (e) => globo(e.type === 'focus' ? null : e, el, partes(el));
    el.addEventListener('pointermove', ver); el.addEventListener('pointerdown', ver); el.addEventListener('focus', ver);
    el.addEventListener('pointerleave', sinGlobo); el.addEventListener('blur', sinGlobo);
  });
}

// ---- encabezado igual en las dos hojas (los textos llegan ya escapados)
let cielo = null;
export function encabezado({ hora, arriba, titulo, frase, botones = '' }) {
  cielo ||= momentoDe(hora);
  return `<div class="tb-saludo" data-cielo="${cielo}">${ciudad()}<div><p>${arriba}</p><h2>${titulo}</h2><p>${frase}</p>${botones}</div>
    <button class="tb-cielo" aria-label="Cambiar entre día, tarde y noche"></button></div>`;
}
export function activarCielo(cont) {
  const s = cont.querySelector('.tb-saludo');
  s.querySelector('.tb-cielo').onclick = () => { const o = ['dia', 'tarde', 'noche']; cielo = o[(o.indexOf(cielo) + 1) % 3]; s.dataset.cielo = cielo; };
}

// ---- entrada: los números suben
export function subirNumeros(cont, pesos) {
  if (quieto()) return;
  const t0 = performance.now(), els = [...cont.querySelectorAll('[data-sube]')];
  const paso = (t) => {
    const k = 1 - (1 - Math.min(1, Math.max(0, t - t0) / 700)) ** 3;
    els.forEach((e) => { const n = Math.round(Number(e.dataset.sube) * k); e.textContent = 'pesos' in e.dataset ? pesos(n) : num(n) + (e.dataset.fin || ''); });
    if (k < 1 && els[0]?.isConnected) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}
// Redibuja si cambia el ancho. En el celular la barra del navegador cambia solo el alto: eso no cuenta
export function alCambiarAncho(cont, fn) {
  let espera, ancho = innerWidth;
  addEventListener('resize', () => { if (innerWidth === ancho) return; ancho = innerWidth; clearTimeout(espera); espera = setTimeout(() => { if (cont.offsetParent && cont.childElementCount) fn(); }, 250); });
}
