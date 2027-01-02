// Ingreso a "Mi espacio" (DEMO): celular y clave, y recuperarla sin ayuda de nadie con un código que llega por WhatsApp.
// La primera vez se identifica con nombre y celular. Esos dos datos solos no alcanzan para entrar: los conoce mucha gente.
// Acá las claves viven solo en este navegador y el código se muestra en pantalla. En el sistema real las guarda y
// verifica Supabase, nunca esta página.
export const MIN_CLAVE = 8, MINUTOS_CODIGO = 10, INTENTOS = 5;

// 11 4123-4567, 011 15 4123 4567 y +54 9 11 4123 4567 son el mismo celular
export function celular(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('54') && d.length > 10) d = d.slice(2);
  if (d.startsWith('9') && d.length > 10) d = d.slice(1);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 12) for (const n of [2, 3, 4]) if (d.slice(n, n + 2) === '15') return d.slice(0, n) + d.slice(n + 2);
  return d;
}
const palabras = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter(Boolean);
// Nombre y apellido tienen que coincidir; no importan los acentos, el orden ni un segundo nombre de más
export function mismoNombre(a, b) {
  const [x, y] = [palabras(a), palabras(b)], [corto, largo] = x.length <= y.length ? [x, y] : [y, x];
  return corto.length >= 2 && corto.every((p) => largo.includes(p));
}

// cuentas: Map celular → { nombre, clave (null si todavía no la creó) }
// Reglas del ingreso, sin pantalla (para poder probarlas)
export function crearCuentas({ cuentas, ahora = () => Date.now(), codigoNuevo = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)), alGuardar = () => {} }) {
  const pedidos = new Map(), fallos = new Map();
  return {
    nombreDe: (m) => cuentas.get(celular(m))?.nombre,
    entrar(m, clave) {
      m = celular(m);
      const f = fallos.get(m);
      if (f?.n >= INTENTOS && ahora() < f.hasta) return 'Demasiados intentos. Recuperá tu clave para entrar ahora.';
      if (cuentas.get(m)?.clave && cuentas.get(m).clave === clave) { fallos.delete(m); return ''; }
      fallos.set(m, { n: (f && ahora() < f.hasta ? f.n : 0) + 1, hasta: ahora() + 15 * 60000 });
      return 'El celular o la clave no coinciden.';   // no dice cuál de los dos está mal
    },
    // El código sale solo si los datos coinciden; la pantalla dice lo mismo en los dos casos
    pedirCodigo(m, nombre) {
      m = celular(m);
      if (!cuentas.has(m) || (nombre !== undefined && !mismoNombre(nombre, cuentas.get(m).nombre))) return null;
      const codigo = codigoNuevo();
      pedidos.set(m, { codigo, vence: ahora() + MINUTOS_CODIGO * 60000, n: 0 });
      return codigo;
    },
    cambiarClave(m, codigo, clave) {
      m = celular(m);
      if (String(clave).length < MIN_CLAVE) return `La clave tiene que tener ${MIN_CLAVE} caracteres o más.`;
      const p = pedidos.get(m);
      if (!p || ahora() > p.vence || p.n >= INTENTOS) return 'Ese código no sirve o ya venció. Pedí uno nuevo.';
      if (p.codigo !== String(codigo).replace(/\D/g, '')) { p.n++; return 'Ese código no sirve o ya venció. Pedí uno nuevo.'; }
      pedidos.delete(m); fallos.delete(m); cuentas.set(m, { ...cuentas.get(m), clave }); alGuardar(cuentas);
      return '';
    },
  };
}

const GUARDADO = 'psico-demo-claves-2';
export function crearAcceso({ $, esc, alEntrar }) {
  let guardadas = [];
  try { guardadas = JSON.parse(localStorage.getItem(GUARDADO) || '[]'); } catch { /* sin almacenamiento */ }
  // Laura ya tiene clave; Lucía está cargada por el equipo y todavía no creó la suya
  const cuentas = crearCuentas({ cuentas: new Map([['1155550001', { nombre: 'Laura Gómez', clave: 'consultorio1' }], ['1141234567', { nombre: 'Lucía Fernández', clave: null }], ...guardadas]),
    alGuardar: (c) => { try { localStorage.setItem(GUARDADO, JSON.stringify([...c])); } catch { /* nada */ } } });
  const caja = $('#acceso');
  let cel = '11 5555-0001', nombre;
  const campoClave = (id, etiqueta, auto, valor = '') => `<label for="${id}">${etiqueta}</label><div class="clave"><input id="${id}" type="password" autocomplete="${auto}" required value="${esc(valor)}"><button type="button" data-ver="${id}" aria-pressed="false">Ver</button></div>`;
  const error = (t) => { const e = $('#ac-error'); e.textContent = t; e.classList.toggle('oculto', !t); };
  function conectarVer() {
    caja.querySelectorAll('input').forEach((i) => i.addEventListener('input', () => error('')));   // al corregir, se va el aviso
    caja.querySelectorAll('[data-ver]').forEach((b) => (b.onclick = () => {
      const i = $(`#${b.dataset.ver}`), ver = i.type === 'password';
      i.type = ver ? 'text' : 'password'; b.textContent = ver ? 'Ocultar' : 'Ver'; b.setAttribute('aria-pressed', ver);
    }));
  }

  const campoCel = (id) => `<label for="${id}">Tu celular</label><input type="tel" id="${id}" inputmode="tel" autocomplete="username" required placeholder="11 2345-6789" value="${esc(cel)}">`;
  const completo = (c) => celular(c).length === 10;

  function ingreso() {
    const inicial = celular(cel) === '1155550001' && !guardadas.length ? 'consultorio1' : '';
    caja.innerHTML = `<form id="f-entrar">${campoCel('e-cel')}
        ${campoClave('e-clave', 'Clave', 'current-password', inicial)}
        <p id="ac-error" class="nota no oculto" role="alert"></p>
        <button class="btn btn-azul btn-bloque">Entrar</button></form>
      <div class="ac-links"><button type="button" class="lnk" id="ac-olvide">Olvidé mi clave</button><button type="button" class="lnk" id="ac-primera">Es mi primera vez</button></div>`;
    conectarVer();
    $('#f-entrar').onsubmit = (e) => { e.preventDefault(); cel = $('#e-cel').value; const no = cuentas.entrar(cel, $('#e-clave').value); if (no) return error(no); listo(); };
    $('#ac-olvide').onclick = () => { cel = $('#e-cel').value; nombre = undefined; if (completo(cel)) codigo(); else pedirDatos(false); };
    $('#ac-primera').onclick = () => { cel = ''; nombre = ''; pedirDatos(true); };
  }
  function pedirDatos(primera) {
    caja.innerHTML = `<form id="f-datos"><h2>${primera ? 'Creá tu clave' : 'Recuperá tu clave'}</h2><p class="suave">${primera ? 'Usá los mismos datos que le diste a Psico Studios.' : 'Te mandamos un código por WhatsApp.'}</p>
      ${primera ? `<label for="r-nombre">Nombre y apellido</label><input id="r-nombre" autocomplete="name" required value="${esc(nombre || '')}">` : ''}${campoCel('r-cel')}
      <p id="ac-error" class="nota no oculto" role="alert"></p>
      <button class="btn btn-azul btn-bloque">Mandame el código</button></form><div class="ac-links"><button type="button" class="lnk" id="ac-volver">Volver</button></div>`;
    conectarVer();
    $('#f-datos').onsubmit = (e) => {
      e.preventDefault(); cel = $('#r-cel').value; if (primera) nombre = $('#r-nombre').value;
      if (primera && !mismoNombre(nombre, nombre)) return error('Escribí tu nombre y tu apellido.');
      if (!completo(cel)) return error('Escribí el celular completo, con código de área. Ej: 11 2345-6789.');
      codigo();
    };
    $('#ac-volver').onclick = ingreso; $(primera ? '#r-nombre' : '#r-cel').focus();
  }
  function codigo() {
    const primera = nombre !== undefined, c = cuentas.pedirCodigo(cel, nombre);
    caja.innerHTML = `<form id="f-codigo"><h2>${primera ? 'Creá tu clave' : 'Poné una clave nueva'}</h2>
      <p class="suave">Si tus datos están registrados, te llega un código por WhatsApp al <strong>${esc(cel)}</strong>. Dura ${MINUTOS_CODIGO} minutos.</p>
      <div class="ac-mail"><small>Demo: el WhatsApp que le llegaría</small>${c ? `<br>Tu código de Psico Studios es <strong>${c}</strong> <button type="button" class="lnk" id="ac-usar">Usarlo</button>` : '<br>Ninguno: esos datos no coinciden con un profesional cargado. La persona no se entera, por seguridad.'}</div>
      <label for="r-codigo">Código</label><input id="r-codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>
      ${campoClave('r-clave', `Clave nueva (${MIN_CLAVE} caracteres o más)`, 'new-password')}
      <p id="ac-error" class="nota no oculto" role="alert"></p>
      <button class="btn btn-azul btn-bloque">Guardar y entrar</button></form>
      <div class="ac-links"><button type="button" class="lnk" id="ac-otro">Mandame otro código</button><button type="button" class="lnk" id="ac-volver">Volver</button></div>`;
    conectarVer();
    $('#ac-usar')?.addEventListener('click', () => { $('#r-codigo').value = c; $('#r-clave').focus(); });
    $('#f-codigo').onsubmit = (e) => { e.preventDefault(); const no = cuentas.cambiarClave(cel, $('#r-codigo').value, $('#r-clave').value); if (no) return error(no); guardadas = [1]; listo(); };
    $('#ac-otro').onclick = codigo; $('#ac-volver').onclick = ingreso; $('#r-codigo').focus();
  }
  function listo() { caja.innerHTML = ''; alEntrar(cuentas.nombreDe(cel)); }
  ingreso();
  return { mostrar: ingreso };
}
