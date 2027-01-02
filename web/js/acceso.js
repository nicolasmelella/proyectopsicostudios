// Ingreso a "Mi espacio" (DEMO): mail y clave, y recuperarla sin ayuda de nadie con un código que llega por mail.
// Acá las claves viven solo en este navegador y el código se muestra en pantalla. En el sistema real las guarda y
// verifica Supabase, nunca esta página.
export const MIN_CLAVE = 8, MINUTOS_CODIGO = 10, INTENTOS = 5;

// Reglas del ingreso, sin pantalla (para poder probarlas)
export function crearCuentas({ cuentas, ahora = () => Date.now(), codigoNuevo = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)), alGuardar = () => {} }) {
  const pedidos = new Map(), fallos = new Map();
  const mail = (m) => String(m || '').trim().toLowerCase();
  return {
    existe: (m) => cuentas.has(mail(m)),
    entrar(m, clave) {
      m = mail(m);
      const f = fallos.get(m);
      if (f?.n >= INTENTOS && ahora() < f.hasta) return 'Demasiados intentos. Recuperá tu clave para entrar ahora.';
      if (cuentas.has(m) && cuentas.get(m) && cuentas.get(m) === clave) { fallos.delete(m); return ''; }
      fallos.set(m, { n: (f && ahora() < f.hasta ? f.n : 0) + 1, hasta: ahora() + 15 * 60000 });
      return 'El mail o la clave no coinciden.';   // no dice cuál de los dos está mal
    },
    // Solo sale el mail si la cuenta existe; la pantalla dice lo mismo en los dos casos
    pedirCodigo(m) {
      m = mail(m);
      if (!cuentas.has(m)) return null;
      const codigo = codigoNuevo();
      pedidos.set(m, { codigo, vence: ahora() + MINUTOS_CODIGO * 60000, n: 0 });
      return codigo;
    },
    cambiarClave(m, codigo, clave) {
      m = mail(m);
      if (String(clave).length < MIN_CLAVE) return `La clave tiene que tener ${MIN_CLAVE} caracteres o más.`;
      const p = pedidos.get(m);
      if (!p || ahora() > p.vence || p.n >= INTENTOS) return 'Ese código no sirve o ya venció. Pedí uno nuevo.';
      if (p.codigo !== String(codigo).replace(/\D/g, '')) { p.n++; return 'Ese código no sirve o ya venció. Pedí uno nuevo.'; }
      pedidos.delete(m); fallos.delete(m); cuentas.set(m, clave); alGuardar(cuentas);
      return '';
    },
  };
}

const GUARDADO = 'psico-demo-claves';
export function crearAcceso({ $, esc, alEntrar }) {
  let guardadas = [];
  try { guardadas = JSON.parse(localStorage.getItem(GUARDADO) || '[]'); } catch { /* sin almacenamiento */ }
  // Laura ya tiene clave; Lucía está cargada por el equipo y todavía no creó la suya
  const cuentas = crearCuentas({ cuentas: new Map([['laura.gomez@ejemplo.com', 'consultorio1'], ['lucia.fernandez@ejemplo.com', null], ...guardadas]),
    alGuardar: (c) => { try { localStorage.setItem(GUARDADO, JSON.stringify([...c])); } catch { /* nada */ } } });
  const caja = $('#acceso');
  let mail = 'laura.gomez@ejemplo.com';
  const campoClave = (id, etiqueta, auto, valor = '') => `<label for="${id}">${etiqueta}</label><div class="clave"><input id="${id}" type="password" autocomplete="${auto}" required value="${esc(valor)}"><button type="button" data-ver="${id}" aria-pressed="false">Ver</button></div>`;
  const error = (t) => { const e = $('#ac-error'); e.textContent = t; e.classList.toggle('oculto', !t); };
  function conectarVer() {
    caja.querySelectorAll('input').forEach((i) => i.addEventListener('input', () => error('')));   // al corregir, se va el aviso
    caja.querySelectorAll('[data-ver]').forEach((b) => (b.onclick = () => {
      const i = $(`#${b.dataset.ver}`), ver = i.type === 'password';
      i.type = ver ? 'text' : 'password'; b.textContent = ver ? 'Ocultar' : 'Ver'; b.setAttribute('aria-pressed', ver);
    }));
  }

  function ingreso() {
    const inicial = mail === 'laura.gomez@ejemplo.com' && !guardadas.length ? 'consultorio1' : '';
    caja.innerHTML = `<form id="f-entrar"><label for="e-mail">Mail</label><input type="email" id="e-mail" autocomplete="username" required value="${esc(mail)}">
        ${campoClave('e-clave', 'Clave', 'current-password', inicial)}
        <p id="ac-error" class="nota no oculto" role="alert"></p>
        <button class="btn btn-azul btn-bloque">Entrar</button></form>
      <div class="ac-links"><button type="button" class="lnk" id="ac-olvide">Olvidé mi clave</button><button type="button" class="lnk" id="ac-primera">Es mi primera vez</button></div>`;
    conectarVer();
    $('#f-entrar').onsubmit = (e) => { e.preventDefault(); mail = $('#e-mail').value; const no = cuentas.entrar(mail, $('#e-clave').value); if (no) return error(no); listo(); };
    const ir = (primera) => { const i = $('#e-mail'); mail = i.value; if (mail && i.checkValidity()) codigo(primera); else pedirMail(primera); };
    $('#ac-olvide').onclick = () => ir(false);
    $('#ac-primera').onclick = () => { mail = ''; pedirMail(true); };
  }
  function pedirMail(primera) {
    caja.innerHTML = `<form id="f-mail"><h2>${primera ? 'Creá tu clave' : 'Recuperá tu clave'}</h2><p class="suave">${primera ? 'Usá el mismo mail que le diste a Psico Studios.' : 'Te mandamos un código a tu mail.'}</p>
      <label for="r-mail">Mail</label><input type="email" id="r-mail" autocomplete="username" required value="${esc(mail)}">
      <button class="btn btn-azul btn-bloque">Mandame el código</button></form><div class="ac-links"><button type="button" class="lnk" id="ac-volver">Volver</button></div>`;
    $('#f-mail').onsubmit = (e) => { e.preventDefault(); mail = $('#r-mail').value; codigo(primera); };
    $('#ac-volver').onclick = ingreso; $('#r-mail').focus();
  }
  function codigo(primera) {
    const c = cuentas.pedirCodigo(mail);
    caja.innerHTML = `<form id="f-codigo"><h2>${primera ? 'Creá tu clave' : 'Poné una clave nueva'}</h2>
      <p class="suave">Si <strong>${esc(mail)}</strong> está registrado, te llega un código. Dura ${MINUTOS_CODIGO} minutos.</p>
      <div class="ac-mail"><small>Demo: el mail que le llegaría</small>${c ? `<br>Tu código de Psico Studios es <strong>${c}</strong> <button type="button" class="lnk" id="ac-usar">Usarlo</button>` : '<br>Ninguno: ese mail no está cargado como profesional. La persona no se entera, por seguridad.'}</div>
      <label for="r-codigo">Código</label><input id="r-codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>
      ${campoClave('r-clave', `Clave nueva (${MIN_CLAVE} caracteres o más)`, 'new-password')}
      <p id="ac-error" class="nota no oculto" role="alert"></p>
      <button class="btn btn-azul btn-bloque">Guardar y entrar</button></form>
      <div class="ac-links"><button type="button" class="lnk" id="ac-otro">Mandame otro código</button><button type="button" class="lnk" id="ac-volver">Volver</button></div>`;
    conectarVer();
    $('#ac-usar')?.addEventListener('click', () => { $('#r-codigo').value = c; $('#r-clave').focus(); });
    $('#f-codigo').onsubmit = (e) => { e.preventDefault(); const no = cuentas.cambiarClave(mail, $('#r-codigo').value, $('#r-clave').value); if (no) return error(no); guardadas = [1]; listo(); };
    $('#ac-otro').onclick = () => codigo(primera); $('#ac-volver').onclick = ingreso; $('#r-codigo').focus();
  }
  function listo() { caja.innerHTML = ''; alEntrar(mail.trim().toLowerCase()); }
  ingreso();
  return { mostrar: ingreso };
}
