// Ingreso a "Mi espacio" (DEMO): con Google u Outlook, o con celular y clave, y recuperarla sin ayuda de nadie con un código que llega por WhatsApp.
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
export function crearCuentas({ cuentas, sociales = new Map(), ahora = () => Date.now(), codigoNuevo = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)), alGuardar = () => {} }) {
  const pedidos = new Map(), fallos = new Map();
  return {
    datosDe: (m) => ({ cel: celular(m), nombre: cuentas.get(celular(m))?.nombre, nueva: !!cuentas.get(celular(m))?.nueva }),
    // Google u Outlook. Ahí el celular lo escribe la persona y nadie lo verificó: si ya es de un profesional cargado, entra
    // con la cuenta vacía y el equipo confirma que es la misma persona antes de mostrarle esas reservas.
    datosSocial(id) {
      const s = sociales.get(id); if (!s) return null;
      return s.unida ? this.datosDe(s.unida) : { cel: id, nombre: s.nombre, nueva: true, porUnir: s.porUnir ? id : null };
    },
    crearSocial(id, nombre, cel) {
      if (sociales.has(id)) return;   // ya tiene cuenta: no se pisa
      sociales.set(id, { nombre: String(nombre).trim(), cel: celular(cel), porUnir: cuentas.has(celular(cel)) }); alGuardar(cuentas, sociales);
    },
    unir(id) {   // lo hace el equipo
      const s = sociales.get(id); if (!s?.porUnir) return null;
      Object.assign(s, { porUnir: false, unida: s.cel }); alGuardar(cuentas, sociales); return this.datosSocial(id);
    },
    entrar(m, clave) {
      m = celular(m);
      const f = fallos.get(m);
      if (f?.n >= INTENTOS && ahora() < f.hasta) return 'Demasiados intentos. Recuperá tu clave para entrar ahora.';
      if (cuentas.get(m)?.clave && cuentas.get(m).clave === clave) { fallos.delete(m); return ''; }
      fallos.set(m, { n: (f && ahora() < f.hasta ? f.n : 0) + 1, hasta: ahora() + 15 * 60000 });
      return 'El celular o la clave no coinciden.';   // no dice cuál de los dos está mal
    },
    // Para recuperar la clave, el código sale solo si el celular ya tiene cuenta. Con nombre (primera vez) sale siempre:
    // demuestra que el celular es suyo, y recién ahí se sabe si ya estaba cargado o si es alguien nuevo.
    pedirCodigo(m, nombre) {
      m = celular(m);
      if (!cuentas.has(m) && nombre === undefined) return null;
      const codigo = codigoNuevo();
      pedidos.set(m, { codigo, nombre, vence: ahora() + MINUTOS_CODIGO * 60000, n: 0 });
      return codigo;
    },
    cambiarClave(m, codigo, clave) {
      m = celular(m);
      if (String(clave).length < MIN_CLAVE) return `La clave tiene que tener ${MIN_CLAVE} caracteres o más.`;
      const p = pedidos.get(m);
      if (!p || ahora() > p.vence || p.n >= INTENTOS) return 'Ese código no sirve o ya venció. Pedí uno nuevo.';
      if (p.codigo !== String(codigo).replace(/\D/g, '')) { p.n++; return 'Ese código no sirve o ya venció. Pedí uno nuevo.'; }
      pedidos.delete(m);
      const c = cuentas.get(m);
      // El celular es suyo pero estaba cargado con otro nombre: no ve datos de otra persona, lo resuelve el equipo
      if (c && p.nombre !== undefined && !mismoNombre(p.nombre, c.nombre)) return 'Ese celular ya está registrado con otro nombre. Escribinos y lo revisamos.';
      fallos.delete(m); cuentas.set(m, c ? { ...c, clave } : { nombre: String(p.nombre).trim(), clave, nueva: true }); alGuardar(cuentas, sociales);
      return '';
    },
  };
}

const SOCIAL = {
  google: { nombre: 'Google', empresa: 'Google', logo: '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.500c0-1.600-.2-3.100-.4-4.500H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.500z"/><path fill="#FBBC05" d="M10.500 28.600c-.5-1.500-.8-3-.8-4.600s.3-3.100.8-4.600l-8-6.200C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.900-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>' },
  outlook: { nombre: 'Outlook', empresa: 'Microsoft', logo: '<svg viewBox="0 0 21 21" width="19" height="19" aria-hidden="true"><path fill="#f25022" d="M0 0h10v10H0z"/><path fill="#7fba00" d="M11 0h10v10H11z"/><path fill="#00a4ef" d="M0 11h10v10H0z"/><path fill="#ffb900" d="M11 11h10v10H11z"/></svg>' },
};
const GUARDADO = 'psico-demo-cuentas-3';
export function crearAcceso({ $, esc, alEntrar }) {
  let guardadas = [], sociales = [];
  try { ({ cuentas: guardadas = [], sociales = [] } = JSON.parse(localStorage.getItem(GUARDADO) || '{}')); } catch { /* sin almacenamiento */ }
  // Laura ya tiene clave; Lucía está cargada por el equipo y todavía no creó la suya
  const cuentas = crearCuentas({ cuentas: new Map([['1155550001', { nombre: 'Laura Gómez', clave: 'consultorio1' }], ['1141234567', { nombre: 'Lucía Fernández', clave: null }], ...guardadas]),
    sociales: new Map([['google:laura', { unida: '1155550001' }], ['outlook:laura', { unida: '1155550001' }], ...sociales]),
    alGuardar: (c, s) => { try { localStorage.setItem(GUARDADO, JSON.stringify({ cuentas: [...c], sociales: [...s] })); } catch { /* nada */ } } });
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
    caja.innerHTML = `<div class="ac-social">${Object.entries(SOCIAL).map(([k, x]) => `<button type="button" class="btn btn-bloque" data-social="${k}">${x.logo} Continuar con ${x.nombre}</button>`).join('')}</div>
      <p class="ac-o"><span>o con tu celular</span></p><form id="f-entrar">${campoCel('e-cel')}
        ${campoClave('e-clave', 'Clave', 'current-password', inicial)}
        <p id="ac-error" class="nota no oculto" role="alert"></p>
        <button class="btn btn-azul btn-bloque">Entrar</button></form>
      <div class="ac-links"><button type="button" class="lnk" id="ac-olvide">Olvidé mi clave</button><button type="button" class="lnk" id="ac-primera">Soy nuevo: crear mi cuenta</button></div>`;
    conectarVer();
    caja.querySelectorAll('[data-social]').forEach((b) => (b.onclick = () => elegirCuenta(b.dataset.social)));
    $('#f-entrar').onsubmit = (e) => { e.preventDefault(); cel = $('#e-cel').value; const no = cuentas.entrar(cel, $('#e-clave').value); if (no) return error(no); listo(); };
    $('#ac-olvide').onclick = () => { cel = $('#e-cel').value; nombre = undefined; if (completo(cel)) codigo(); else pedirDatos(false); };
    $('#ac-primera').onclick = () => { cel = ''; nombre = ''; pedirDatos(true); };
  }
  // En el sistema real acá se abre la ventana de Google o de Microsoft: la clave de la persona nunca pasa por esta página
  function elegirCuenta(red) {
    const x = SOCIAL[red];
    caja.innerHTML = `<h2 style="margin-top:16px">Continuar con ${x.nombre}</h2>
      <div class="ac-mail"><small>Demo: acá se abre la ventana de ${x.empresa}</small><br>¿Con quién probás?</div>
      <div class="ac-social"><button type="button" class="btn btn-borde btn-bloque" id="so-nueva">Alguien que entra por primera vez</button>
        <button type="button" class="btn btn-borde btn-bloque" id="so-laura">Laura, que ya entró antes</button></div>
      <div class="ac-links"><button type="button" class="lnk" id="ac-volver">Volver</button></div>`;
    $('#so-laura').onclick = () => alEntrar(cuentas.datosSocial(`${red}:laura`));
    $('#so-nueva').onclick = () => completarDatos(red);
    $('#ac-volver').onclick = ingreso;
  }
  function completarDatos(red) {
    cel = '';
    caja.innerHTML = `<form id="f-social"><h2>Un paso más</h2><p class="suave">Te lo pedimos solo esta vez, para saber quién sos y poder avisarte.</p>
      <label for="s-nombre">Nombre y apellido</label><input id="s-nombre" autocomplete="name" required>${campoCel('s-cel')}
      <p id="ac-error" class="nota no oculto" role="alert"></p>
      <button class="btn btn-azul btn-bloque">Entrar</button></form>
      <div class="ac-mail"><small>Demo</small><br>Con cualquier celular entrás como alguien nuevo. Con 11 4123-4567 ves qué pasa si ya estaba cargado.</div>
      <div class="ac-links"><button type="button" class="lnk" id="ac-volver">Volver</button></div>`;
    conectarVer();
    $('#f-social').onsubmit = (e) => {
      e.preventDefault(); cel = $('#s-cel').value; const n = $('#s-nombre').value;
      if (!mismoNombre(n, n)) return error('Escribí tu nombre y tu apellido.');
      if (!completo(cel)) return error('Escribí el celular completo, con código de área. Ej: 11 2345-6789.');
      const id = `${red}:${Date.now()}`;   // cada prueba es una cuenta distinta
      cuentas.crearSocial(id, n, cel); caja.innerHTML = ''; alEntrar(cuentas.datosSocial(id));
    };
    $('#ac-volver').onclick = ingreso;
  }
  function pedirDatos(primera) {
    caja.innerHTML = `<form id="f-datos"><h2>${primera ? 'Creá tu cuenta' : 'Recuperá tu clave'}</h2><p class="suave">${primera ? 'Te mandamos un código por WhatsApp para confirmar que el celular es tuyo. Si ya alquilaste con nosotros, usá el mismo número y vas a ver tus reservas.' : 'Te mandamos un código por WhatsApp.'}</p>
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
    caja.innerHTML = `<form id="f-codigo"><h2>${primera ? 'Confirmá tu celular' : 'Poné una clave nueva'}</h2>
      <p class="suave">${primera ? 'Te mandamos' : 'Si ese celular tiene cuenta, te llega'} un código por WhatsApp al <strong>${esc(cel)}</strong>. Dura ${MINUTOS_CODIGO} minutos.</p>
      <div class="ac-mail"><small>Demo: el WhatsApp que le llegaría</small>${c ? `<br>Tu código de Psico Studios es <strong>${c}</strong> <button type="button" class="lnk" id="ac-usar">Usarlo</button>` : '<br>Ninguno: ese celular todavía no tiene cuenta.'}</div>
      <label for="r-codigo">Código</label><input id="r-codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>
      ${campoClave('r-clave', `${primera ? 'Elegí tu clave' : 'Clave nueva'} (${MIN_CLAVE} caracteres o más)`, 'new-password')}
      <p id="ac-error" class="nota no oculto" role="alert"></p>
      <button class="btn btn-azul btn-bloque">${primera ? 'Crear mi cuenta' : 'Guardar y entrar'}</button></form>
      ${primera ? '' : '<p class="suave" style="margin:14px 0 0">¿Todavía no tenés cuenta? <button type="button" class="lnk" id="ac-nueva">Creala acá</button></p>'}
      <div class="ac-links"><button type="button" class="lnk" id="ac-otro">Mandame otro código</button><button type="button" class="lnk" id="ac-volver">Volver</button></div>`;
    conectarVer();
    $('#ac-usar')?.addEventListener('click', () => { $('#r-codigo').value = c; $('#r-clave').focus(); });
    $('#f-codigo').onsubmit = (e) => { e.preventDefault(); const no = cuentas.cambiarClave(cel, $('#r-codigo').value, $('#r-clave').value); if (no) return error(no); guardadas = [1]; listo(); };
    $('#ac-otro').onclick = codigo; $('#ac-volver').onclick = ingreso;
    $('#ac-nueva')?.addEventListener('click', () => { nombre = ''; pedirDatos(true); });
  }
  function listo() { caja.innerHTML = ''; alEntrar(cuentas.datosDe(cel)); }
  ingreso();
  return { mostrar() { cel ||= '11 5555-0001'; ingreso(); }, unir: (id) => cuentas.unir(id) };
}
