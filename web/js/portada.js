// Portada: buscador de consultorios libres (por horas o fijo), resultados con foto y paso
// directo al formulario de reserva. Usa la misma disponibilidad y los mismos precios de siempre.
import { crearCliente, esDemo, esc, pesos, hoyAR, horaAR, sumarDias, diaSemana, fechaLarga, fechaCorta, horaTxt, rangos, precioHora, mensajeError, linkWhatsApp } from './comun.js';
import { WHATSAPP_AYUDA } from './config.js';
import { CATALOGO, INCLUYE, POLITICA, personas, maxPersonas } from './catalogo.js';
import { preguntar as preguntarBianki, completar as completarBusqueda, responderTema, tambienBusca } from './bianki.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const foto = (f, chica) => `img/consultorios/${f}${chica ? '-chica' : ''}.jpg`;
const demo = () => (esDemo() ? '&demo' : '');
const TIPOS = { todos: 'Cualquier consultorio', sillones: 'Con sillones', escritorio: 'Con escritorio', grupos: 'Para grupos' };
const DIAS_PL = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

const sb = await crearCliente();
const st = { cfg: {}, precios: [], cons: [], libres: new Map(), cargado: new Set(), fijos: new Map(),
  modo: 'horas', fecha: null, dia: 1, hora: 15, dur: 1, tipo: 'todos', consultorio: null, orden: 'precio' };
const cfgN = (k, d) => Number(st.cfg[k] ?? d);
const apertura = () => cfgN('hora_apertura', 8), cierre = () => cfgN('hora_cierre', 21), corte = () => cfgN('hora_fin_manana', 13);
const datos = (c) => CATALOGO[c.id] || { corto: c.nombre, lema: '', fotos: [], muebles: [], capacidad: '1', tipos: [] };
const nombreCorto = (c) => datos(c).corto;

// Último día que se puede reservar: fin del mes que viene (igual que la base)
function fechaMaxima() {
  const [a, m] = hoyAR().split('-').map(Number);
  return new Date(Date.UTC(a, m - 1 + cfgN('meses_reserva_maximo', 2), 0)).toISOString().slice(0, 10);
}
// Primer día del fijo para ese día de la semana (desde mañana)
const inicioFijo = (d) => { let f = sumarDias(hoyAR(), 1); while (diaSemana(f) !== d) f = sumarDias(f, 1); return f; };

// ---------------------------------------------------------------- datos
async function cargarBase() {
  const [c, p, k] = await Promise.all([
    sb.from('config').select('clave, valor'),
    sb.from('precios').select('modalidad, franja, valor, vigente_desde'),
    sb.from('consultorios').select('id, nombre, orden, activo, online').order('orden'),
  ]);
  const error = c.error || p.error || k.error;
  if (error) throw error;
  st.cfg = Object.fromEntries(c.data.map((r) => [r.clave, r.valor]));
  st.precios = p.data;
  st.cons = k.data.filter((x) => x.activo && x.online);
}
// Disponibilidad por horas de un rango de días (se pide una vez y queda guardada)
async function asegurar(desde, hasta) {
  let falta = false;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) if (!st.cargado.has(f)) { falta = true; break; }
  if (!falta) return;
  const { data, error } = await sb.rpc('disponibilidad', { p_desde: desde, p_hasta: hasta });
  if (error) throw error;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) { st.cargado.add(f); st.libres.set(f, new Map()); }
  for (const r of data) {
    const m = st.libres.get(r.fecha);
    if (!m.has(r.hora)) m.set(r.hora, new Set());
    m.get(r.hora).add(r.consultorio_id);
  }
}
async function asegurarFijo(dia) {
  if (st.fijos.has(dia)) return;
  const { data, error } = await sb.rpc('disponibilidad_fijo', { p_dia: dia, p_desde: inicioFijo(dia) });
  if (error) throw error;
  const m = new Map();
  for (const r of data) { if (!m.has(r.hora)) m.set(r.hora, new Set()); m.get(r.hora).add(r.consultorio_id); }
  st.fijos.set(dia, m);
}
const libreH = (f, h, c) => !!st.libres.get(f)?.get(h)?.has(c);
const libreF = (d, h, c) => !!st.fijos.get(d)?.get(h)?.has(c);
const horasDe = (h, n) => Array.from({ length: n }, (_, i) => h + i);
const filtrados = () => st.cons.filter((c) => (st.tipo === 'todos' || (datos(c).tipos || []).includes(st.tipo)) && (!st.consultorio || c.id === st.consultorio));
const precioDe = (mod, hs, f) => hs.reduce((t, h) => t + precioHora(st.precios, st.cfg, mod, h, f), 0);

// ---------------------------------------------------------------- buscador
function valoresIniciales() {
  const hoy = hoyAR(), ahora = horaAR();
  let f = hoy;
  if (ahora + 1 >= cierre() || diaSemana(hoy) === 7) { f = sumarDias(hoy, 1); if (diaSemana(f) === 7) f = sumarDias(f, 1); }
  st.fecha = f;
  st.hora = f === hoy ? Math.max(apertura(), ahora + 1) : 15;
  st.dia = diaSemana(f) === 7 ? 1 : diaSemana(f);
}
function pintarBuscador() {
  $$('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === st.modo));
  $('#campo-fecha').classList.toggle('oculto', st.modo === 'fijo');
  $('#campo-dia').classList.toggle('oculto', st.modo !== 'fijo');
  $('#b-fecha').min = hoyAR(); $('#b-fecha').max = fechaMaxima();
  $('#b-fecha').value = st.fecha; $('#b-dia').value = String(st.dia);
  $('#b-hora').innerHTML = horasDe(apertura(), cierre() - apertura()).map((h) => `<option value="${h}">${horaTxt(h)}</option>`).join('');
  $('#b-hora').value = String(st.hora); $('#b-dur').value = String(st.dur); $('#b-tipo').value = st.tipo;
}
function leerBuscador() {
  st.fecha = $('#b-fecha').value || st.fecha;
  st.dia = Number($('#b-dia').value);
  st.hora = Number($('#b-hora').value); st.dur = Number($('#b-dur').value); st.tipo = $('#b-tipo').value;
}
// La búsqueda queda en la dirección, para compartirla o volver
function guardarEnDireccion() {
  const q = new URLSearchParams();
  q.set('m', st.modo);
  if (st.modo === 'fijo') q.set('ds', st.dia); else q.set('f', st.fecha);
  q.set('h', st.hora); q.set('d', st.dur);
  if (st.tipo !== 'todos') q.set('t', st.tipo);
  if (st.consultorio) q.set('c', st.consultorio);
  if (esDemo()) q.set('demo', '');
  history.replaceState(null, '', `?${q.toString().replace('demo=', 'demo')}#resultados`);
}
function leerDireccion() {
  const q = new URLSearchParams(location.search);
  if (!q.has('m')) return false;
  st.modo = q.get('m') === 'fijo' ? 'fijo' : 'horas';
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.get('f') || '')) st.fecha = q.get('f');
  if (/^[1-6]$/.test(q.get('ds') || '')) st.dia = Number(q.get('ds'));
  if (/^\d{1,2}$/.test(q.get('h') || '')) st.hora = Number(q.get('h'));
  if (/^[1-4]$/.test(q.get('d') || '')) st.dur = Number(q.get('d'));
  if (TIPOS[q.get('t')]) st.tipo = q.get('t');
  if (/^\d+$/.test(q.get('c') || '')) st.consultorio = Number(q.get('c'));
  return true;
}

// ---------------------------------------------------------------- resultados
function tarjeta(c, { etiqueta = '', precio, sub, boton, href, verde = false }) {
  const d = datos(c);
  return `<article class="card">
    <button type="button" class="card-foto" data-ficha="${c.id}" aria-label="Ver fotos de ${esc(d.corto)}">
      <img src="${foto(d.fotos[0] || 'c1-a', true)}" alt="" width="640" height="427" loading="lazy">
      ${etiqueta ? `<span class="etiqueta ${verde ? 'verde' : ''}">${esc(etiqueta)}</span>` : ''}
      ${d.fotos.length > 1 ? `<span class="n-fotos">${d.fotos.length} fotos</span>` : ''}</button>
    <div class="card-txt">
      <div class="precio">${pesos(precio)} <small>${esc(sub)}</small></div>
      <div class="nombre">${esc(d.corto)} <span>· ${esc(personas(d.capacidad))}</span></div>
      <div class="detalle">${esc((d.tipos || []).map((t) => TIPOS[t]).join(' · '))}</div>
      ${href ? `<a class="btn btn-azul" href="${href}">${esc(boton)}</a>` : ''}
    </div></article>`;
}
async function buscar({ desplazar = true, guardar = true } = {}) {
  const res = $('#res');
  res.innerHTML = '<p class="vacio">Buscando consultorios libres…</p>';
  try {
    if (st.modo === 'fijo') await mostrarFijo(); else await mostrarHoras();
  } catch (err) { res.innerHTML = `<p class="vacio">${esc(mensajeError(err))}</p>`; }
  conectarFichas(res);
  if (guardar) guardarEnDireccion();
  if (desplazar) $('#resultados').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function chipsFiltro(textos) {
  return `<div class="chips-f">${textos.map((t) => `<span>${esc(t)}</span>`).join('')}
    ${st.tipo !== 'todos' ? `<button type="button" data-quitar="tipo">${esc(TIPOS[st.tipo])} ×</button>` : ''}
    ${st.consultorio ? `<button type="button" data-quitar="cons">${esc(nombreCorto({ id: st.consultorio }))} ×</button>` : ''}</div>`;
}
function ordenar(lista, precioDeC) {
  return [...lista].sort((a, b) => st.orden === 'capacidad' ? maxPersonas(datos(b).capacidad) - maxPersonas(datos(a).capacidad) : precioDeC(a) - precioDeC(b) || a.id - b.id);
}
async function mostrarHoras() {
  const f = st.fecha, hs = horasDe(st.hora, st.dur).filter((h) => h < cierre());
  if (diaSemana(f) === 7) { $('#res').innerHTML = '<p class="vacio">Los domingos está cerrado. Elegí otro día.</p>'; return; }
  if (f > fechaMaxima()) { $('#res').innerHTML = `<p class="vacio">Por ahora se puede reservar hasta el ${esc(fechaLarga(fechaMaxima()).toLowerCase())}.</p>`; return; }
  await asegurar(f, [sumarDias(f, 7), fechaMaxima()].sort()[0]);
  const lista = filtrados();
  const ok = (c, fe = f, hh = hs) => hh.every((h) => libreH(fe, h, c.id)) && hh.length === st.dur;
  const libres = lista.filter((c) => ok(c));
  st.ultimo = libres.length;
  const ocupados = lista.length - libres.length;
  const cuando = `${fechaLarga(f)} · ${horaTxt(st.hora)} por ${st.dur} ${st.dur === 1 ? 'hora' : 'horas'}`;
  let html = `<div class="res-cab"><h2>${libres.length ? `${libres.length} ${libres.length === 1 ? 'consultorio libre' : 'consultorios libres'}` : 'No quedan consultorios libres'}
      <span>· ${esc(cuando)}${ocupados && libres.length ? ` · ${ocupados} ${ocupados === 1 ? 'ocupado' : 'ocupados'} en ese horario` : ''}</span></h2>
      <label>Ordenar por <select id="orden"><option value="precio">precio</option><option value="capacidad">capacidad</option></select></label></div>
    ${chipsFiltro([fechaCorta(f), `${horaTxt(st.hora)} · ${st.dur} h`])}`;
  if (libres.length) {
    const p = (c) => precioDe('suelta', hs, f);
    html += `<div class="grilla">${ordenar(libres, p).map((c) => tarjeta(c, { precio: p(c), sub: `por ${st.dur} ${st.dur === 1 ? 'hora' : 'horas'}`,
      boton: `Reservar ${rangos(hs)}`, href: `reservar.html?p=${encodeURIComponent(`${f}.${c.id}.${hs.join(',')}`)}${demo()}#reservar` })).join('')}</div>`;
    const ahorro = precioDe('suelta', hs, f) - precioDe('fijo', hs, f);
    if (ahorro > 0) html += `<p class="nota" style="text-align:center;margin:26px auto 0">¿Venís todas las semanas? Con <button type="button" class="lnk" data-pasar-fijo style="border:0;background:none;cursor:pointer;padding:0;text-decoration:underline">horario fijo</button> ahorrás ${pesos(ahorro * 4)} por mes en este horario.</p>`;
  } else {
    // Otras opciones: el mismo día a otra hora, u otro día a la misma hora
    const otrasHoras = horasDe(apertura(), cierre() - apertura())
      .filter((h) => h !== st.hora && lista.some((c) => ok(c, f, horasDe(h, st.dur).filter((x) => x < cierre()))))
      .sort((a, b) => Math.abs(a - st.hora) - Math.abs(b - st.hora)).slice(0, 4).sort((a, b) => a - b);
    const otrosDias = [];
    for (let d = sumarDias(f, 1); otrosDias.length < 3 && d <= sumarDias(f, 7) && d <= fechaMaxima(); d = sumarDias(d, 1)) {
      if (diaSemana(d) !== 7 && lista.some((c) => ok(c, d))) otrosDias.push(d);
    }
    html += `<div class="vacio"><strong>Ese horario está completo${st.tipo !== 'todos' || st.consultorio ? ' con ese filtro' : ''}.</strong>
      ${otrasHoras.length || otrosDias.length ? '<br>Mirá estas opciones:' : '<br>Probá con otro día u horario.'}
      <div class="alternativas">${otrasHoras.map((h) => `<button type="button" class="btn btn-borde btn-chico" data-ir-hora="${h}">${horaTxt(h)} el mismo día</button>`).join('')}
        ${otrosDias.map((d) => `<button type="button" class="btn btn-borde btn-chico" data-ir-dia="${d}">${esc(fechaLarga(d))} a las ${horaTxt(st.hora)}</button>`).join('')}</div></div>`;
  }
  $('#res').innerHTML = html;
  conectarResultados();
}
async function mostrarFijo() {
  const d = st.dia, hs = horasDe(st.hora, st.dur).filter((h) => h < cierre());
  await asegurarFijo(d);
  const minTarde = cfgN('min_horas_fijo_tarde', 2);
  const corto = hs.some((h) => h >= corte()) && hs.length < minTarde;
  const lista = filtrados();
  const libres = corto ? [] : lista.filter((c) => hs.length === st.dur && hs.every((h) => libreF(d, h, c.id)));
  st.ultimo = libres.length;
  const hoy = hoyAR();
  let html = `<div class="res-cab"><h2>${libres.length ? `${libres.length} ${libres.length === 1 ? 'consultorio libre' : 'consultorios libres'} todas las semanas` : 'Horario fijo'}
      <span>· todos los ${DIAS_PL[d]} · ${horaTxt(st.hora)} por ${st.dur} ${st.dur === 1 ? 'hora' : 'horas'} · desde el ${esc(fechaCorta(inicioFijo(d)))}</span></h2>
      <label>Ordenar por <select id="orden"><option value="precio">precio</option><option value="capacidad">capacidad</option></select></label></div>
    ${chipsFiltro([`Todos los ${DIAS_PL[d]}`, `${horaTxt(st.hora)} · ${st.dur} h`])}`;
  if (corto) {
    html += `<div class="vacio"><strong>Por la tarde (desde las ${horaTxt(corte())}) el horario fijo es de ${minTarde} horas seguidas como mínimo.</strong>
      <div class="alternativas"><button type="button" class="btn btn-azul btn-chico" data-dur="${minTarde}">Buscar ${minTarde} horas</button></div></div>`;
  } else if (libres.length) {
    const p = () => precioDe('fijo', hs, hoy);
    const ahorro = (precioDe('suelta', hs, hoy) - p()) * 4;
    html += `<div class="grilla">${ordenar(libres, p).map((c) => tarjeta(c, { precio: p(), sub: 'por semana', verde: ahorro > 0,
      etiqueta: ahorro > 0 ? `Ahorrás ${pesos(ahorro)} por mes` : '', boton: `Quiero este horario fijo`,
      href: `reservar.html?fijo=${d}&h=${hs.join(',')}&c=${c.id}${demo()}#reservar` })).join('')}</div>
      <p class="nota" style="text-align:center;margin:22px auto 0">Se paga por mes, por adelantado, del 1 al ${esc(st.cfg.dia_limite_pago_fijo || 10)}. El horario es tuyo todas las semanas.</p>`;
  } else {
    const otras = horasDe(apertura(), cierre() - apertura()).filter((h) => h !== st.hora && lista.some((c) => horasDe(h, st.dur).every((x) => x < cierre() && libreF(d, x, c.id))))
      .sort((a, b) => Math.abs(a - st.hora) - Math.abs(b - st.hora)).slice(0, 5).sort((a, b) => a - b);
    html += `<div class="vacio"><strong>No hay un consultorio libre todas las semanas en ese horario.</strong>
      ${otras.length ? `<br>Los ${DIAS_PL[d]} hay lugar a estas horas:<div class="alternativas">${otras.map((h) => `<button type="button" class="btn btn-borde btn-chico" data-ir-hora="${h}">${horaTxt(h)}</button>`).join('')}</div>` : '<br>Probá con otro día de la semana.'}</div>`;
  }
  $('#res').innerHTML = html;
  conectarResultados();
}
function conectarResultados() {
  const o = $('#orden'); if (o) { o.value = st.orden; o.onchange = () => { st.orden = o.value; buscar({ desplazar: false }); }; }
  $$('[data-ir-hora]').forEach((b) => (b.onclick = () => { st.hora = Number(b.dataset.irHora); pintarBuscador(); buscar({ desplazar: false }); }));
  $$('[data-ir-dia]').forEach((b) => (b.onclick = () => { st.fecha = b.dataset.irDia; pintarBuscador(); buscar({ desplazar: false }); }));
  $$('[data-dur]').forEach((b) => (b.onclick = () => { st.dur = Number(b.dataset.dur); pintarBuscador(); buscar({ desplazar: false }); }));
  $$('[data-quitar]').forEach((b) => (b.onclick = () => { if (b.dataset.quitar === 'tipo') st.tipo = 'todos'; else st.consultorio = null; pintarBuscador(); buscar({ desplazar: false }); }));
  $('[data-pasar-fijo]')?.addEventListener('click', () => { st.modo = 'fijo'; st.dia = diaSemana(st.fecha); if (st.hora >= corte() && st.dur < cfgN('min_horas_fijo_tarde', 2)) st.dur = cfgN('min_horas_fijo_tarde', 2); pintarBuscador(); buscar({ desplazar: false }); });
}

// ---------------------------------------------------------------- consultorios y ficha
function pintarConsultorios() {
  const desde = (c) => precioHora(st.precios, st.cfg, 'suelta', apertura(), hoyAR());
  $('#tira-cons').innerHTML = st.cons.map((c) => {
    const d = datos(c);
    return `<article class="card"><button type="button" class="card-foto" data-ficha="${c.id}" aria-label="Ver fotos de ${esc(d.corto)}">
        <img src="${foto(d.fotos[0] || 'c1-a', true)}" alt="" width="640" height="427" loading="lazy">${d.fotos.length > 1 ? `<span class="n-fotos">${d.fotos.length} fotos</span>` : ''}</button>
      <div class="card-txt"><div class="nombre">${esc(d.corto)} <span>· ${esc(personas(d.capacidad))}</span></div>
        <div class="detalle">${esc(d.lema)}</div>
        <button type="button" class="btn btn-borde btn-chico" data-ver-libres="${c.id}" style="margin-top:10px">Ver horarios libres</button></div></article>`;
  }).join('') + `<article class="card"><button type="button" class="card-foto" data-comunes aria-label="Ver recepción y sala de espera">
      <img src="${foto('espacio-a', true)}" alt="" width="640" height="427" loading="lazy"></button>
      <div class="card-txt"><div class="nombre">Recepción y sala de espera</div><div class="detalle">Tus pacientes esperan cómodos mientras terminás la sesión anterior.</div></div></article>`;
  conectarFichas($('#tira-cons'));
  $$('[data-ver-libres]').forEach((b) => (b.onclick = () => { st.consultorio = Number(b.dataset.verLibres); buscar(); }));
  $('[data-comunes]').onclick = () => abrirFicha(null);
}
// Tocar un consultorio abre su ficha, con la búsqueda que había (día, hora, horas)
function linkFicha(id) {
  const q = new URLSearchParams({ c: id, m: st.modo, h: st.hora, d: st.dur });
  if (st.modo === 'fijo') q.set('ds', st.dia); else q.set('f', st.fecha);
  return `consultorio.html?${q}${esDemo() ? '&demo' : ''}`;
}
function conectarFichas(el) { $$('[data-ficha]', el).forEach((b) => (b.onclick = () => { location.href = linkFicha(Number(b.dataset.ficha)); })); }
function abrirFicha(id) {
  const c = st.cons.find((x) => x.id === id);
  const d = c ? datos(c) : { corto: 'Recepción y sala de espera', lema: 'Recepción y sala de espera en un edificio de pleno Microcentro.', fotos: ['espacio-a', 'espacio-c', 'espacio-b'], muebles: [] };
  let i = 0;
  const pintar = () => {
    $('#ficha-hoja').innerHTML = `<button type="button" class="cerrar" aria-label="Cerrar">×</button>
      <div class="galeria"><img src="${foto(d.fotos[i])}" alt="${esc(d.corto)}, foto ${i + 1} de ${d.fotos.length}" width="1400" height="920">
        ${d.fotos.length > 1 ? '<button type="button" class="nav ant" aria-label="Foto anterior">‹</button><button type="button" class="nav sig" aria-label="Foto siguiente">›</button>' : ''}</div>
      <div class="hoja-txt"><h3 id="ficha-t" style="font-size:1.3rem">${esc(d.corto)}</h3><p style="color:var(--gris);margin:6px 0 0">${esc(d.lema)}</p>
        ${c ? `<p style="margin:8px 0 0"><strong>${esc(personas(d.capacidad))}</strong>${d.metros ? ` · ${esc(d.metros)}` : ''}</p>` : ''}
        ${d.muebles.length ? `<ul>${d.muebles.map((m) => `<li>${esc(m)}</li>`).join('')}<li>Wifi</li></ul>` : ''}
        ${c ? `<button type="button" class="btn btn-azul" id="ficha-libres" style="margin-top:16px">Ver horarios libres de este consultorio</button>` : ''}</div>`;
    $('#ficha-hoja .cerrar').onclick = cerrarFicha;
    $('#ficha-hoja .ant')?.addEventListener('click', () => { i = (i - 1 + d.fotos.length) % d.fotos.length; pintar(); });
    $('#ficha-hoja .sig')?.addEventListener('click', () => { i = (i + 1) % d.fotos.length; pintar(); });
    $('#ficha-libres')?.addEventListener('click', () => { cerrarFicha(); st.consultorio = id; buscar(); });
  };
  pintar();
  $('#ficha').classList.remove('oculto');
  document.body.style.overflow = 'hidden';
}
function cerrarFicha() { $('#ficha').classList.add('oculto'); document.body.style.overflow = ''; }
$('#ficha').addEventListener('click', (e) => { if (e.target.id === 'ficha') cerrarFicha(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarFicha(); });

// ---------------------------------------------------------------- precios y preguntas
function pintarPrecios() {
  const hm = apertura(), ht = corte(), hoy = hoyAR();
  const plan = (mod, nombre, texto, dest) => `<div class="plan ${dest ? 'dest' : ''}">${dest ? '<span class="tag">Ahorrás todas las semanas</span>' : ''}
    <h3>${nombre}</h3><p>${texto}</p>
    <dl><dt>Mañana (${hm} a ${ht} hs)</dt><dd>${pesos(precioHora(st.precios, st.cfg, mod, hm, hoy))} <small>/ hora</small></dd>
      <dt>Tarde (${ht} a ${cierre()} hs)</dt><dd>${pesos(precioHora(st.precios, st.cfg, mod, ht, hoy))} <small>/ hora</small></dd></dl></div>`;
  $('#planes').innerHTML = plan('suelta', 'Por horas', 'Reservás cuando lo necesitás.', false) + plan('fijo', 'Horario fijo', 'El mismo día, horario y consultorio cada semana.', true);
  $('#nota-precios').textContent = `Por horas: se confirma al pagar el total. Fijo: se paga por mes, por adelantado, del 1 al ${st.cfg.dia_limite_pago_fijo || 10}. Lunes a sábados de ${hm} a ${cierre()} hs.`;
  $('#desde-precio').textContent = pesos(Math.min(precioHora(st.precios, st.cfg, 'fijo', hm, hoy), precioHora(st.precios, st.cfg, 'suelta', hm, hoy)));
  $('#pie-horario').textContent = `Lunes a sábados de ${hm} a ${cierre()} hs.`;
}
function pintarPreguntas() {
  const fmax = fechaLarga(fechaMaxima()).toLowerCase();
  const P = [
    ['¿Qué incluye el alquiler?', 'El consultorio con aire acondicionado, wifi de alta velocidad, café y snacks, y la recepción con sala de espera para tus pacientes.'],
    ['¿Cómo pago?', 'Por transferencia. En las reservas por horas se paga el total para confirmar: después de reservar mandás la captura por WhatsApp y te confirmamos.'],
    ['¿Qué es el horario fijo?', `El mismo día, horario y consultorio todas las semanas, con precio preferencial. Por la mañana va desde 1 hora; por la tarde, desde ${cfgN('min_horas_fijo_tarde', 2)} horas seguidas. Se paga por mes, del 1 al ${st.cfg.dia_limite_pago_fijo || 10}.`],
    ['¿Puedo cancelar o cambiar una reserva?', `${POLITICA.horas.join(' ')} Para cambiarla, escribinos por WhatsApp.`],
    ['¿Están habilitados para obras sociales?', 'Sí, los consultorios están habilitados por el Ministerio de Salud y para obras sociales.'],
    ['¿Con cuánta anticipación puedo reservar?', `Online podés reservar hasta el ${fmax}. Para más adelante, escribinos.`],
    ['¿Qué horarios tienen?', `Lunes a sábados de ${apertura()} a ${cierre()} hs. Los domingos está cerrado.`],
    ['¿Qué consultorio me conviene?', 'Los que tienen sillones son ideales para sesiones individuales y de pareja; los de escritorio, para entrevistas y evaluaciones; y el Salón, para grupos y talleres de hasta 5 personas.'],
    ['¿Derivan pacientes?', 'Consultanos por WhatsApp y te contamos cómo funciona.'],
  ];
  $('#faq').innerHTML = P.map(([q, a], i) => `<details ${i === 0 ? 'open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
}

// ---------------------------------------------------------------- Bianki (lo primero para buscar)
// Cuántas horas pidió: "2 horas", "dos horas", "de 14 a 16"
function duracionDe(texto) {
  const t = texto.toLowerCase();
  const rango = /\bde\s+(\d{1,2})(?::\d{2})?\s*(?:hs?)?\s+a\s+(\d{1,2})\b/.exec(t);
  if (rango) { const n = Number(rango[2]) - Number(rango[1]); if (n >= 1 && n <= 4) return n; }
  const N = { una: 1, un: 1, dos: 2, tres: 3, cuatro: 4 };
  const m = /\b(una|un|dos|tres|cuatro|[1-4])\s+horas?\b/.exec(t);
  if (m && !/a las\s+\d{1,2}\s+horas?/.test(t.slice(Math.max(0, m.index - 8), m.index + m[0].length))) return N[m[1]] || Number(m[1]);
  return null;
}
function resumenBusqueda() {
  const horas = `${st.dur} ${st.dur === 1 ? 'hora' : 'horas'}`;
  const tipo = st.tipo !== 'todos' ? `, ${TIPOS[st.tipo].toLowerCase()}` : '';
  return st.modo === 'fijo' ? `todos los ${DIAS_PL[st.dia]} a las ${horaTxt(st.hora)}, ${horas}${tipo}` : `el ${fechaLarga(st.fecha).toLowerCase()} a las ${horaTxt(st.hora)}, ${horas}${tipo}`;
}
const respuesta = (t) => { const r = $('#bk-resp'); r.classList.remove('oculto'); $('p', r).textContent = t; $('.bk-acc', r).innerHTML = ''; };
// Botones debajo de la respuesta: seguir por WhatsApp (con el mensaje ya escrito) o buscar un horario
function acciones({ whatsapp, buscar: conBuscar }) {
  const d = $('#bk-resp .bk-acc');
  d.innerHTML = `${conBuscar ? '<button type="button" class="btn btn-azul">Buscar un horario</button>' : ''}${whatsapp ? `<a class="btn ${conBuscar ? 'btn-linea' : 'btn-azul'}" target="_blank" rel="noopener" href="${esc(linkWhatsApp(WHATSAPP_AYUDA, whatsapp))}">Seguir por WhatsApp</a>` : ''}`;
  $('button', d)?.addEventListener('click', () => { const i = $('#bk-texto'); i.value = ''; i.placeholder = '¿Qué día y a qué hora?'; i.focus(); });
}
const contestar = (tema) => responderTema(tema, { precio: (m, h) => { const v = precioHora(st.precios, st.cfg, m, h, hoyAR()); return v ? pesos(v) : ''; },
  apertura: apertura(), corte: corte(), cierre: cierre(), minFijoTarde: cfgN('min_horas_fijo_tarde', 2), diaPago: cfgN('dia_limite_pago_fijo', 10), incluye: INCLUYE, politica: POLITICA.corta });
$('#bianki').onsubmit = async (e) => {
  e.preventDefault();
  const texto = $('#bk-texto').value.trim();
  if (texto.length < 3) return $('#bk-texto').focus();
  $('#bianki').classList.add('pensando'); respuesta('Dejame ver…');
  try {
    const r0 = await preguntarBianki(sb, texto, hoyAR(), { demo: esDemo() });
    if (r0.limite) { respuesta('Me hiciste muchas preguntas seguidas. Probá en un rato o usá los filtros de abajo.'); return; }
    const dicho = contestar(r0.tema);
    if (dicho && !tambienBusca(r0)) { respuesta(dicho.texto); acciones(dicho); return; }
    if (!r0.entendido) { respuesta('No llegué a entenderte. Decime el día y la hora, por ejemplo "el jueves a las 17, 2 horas, con sillones", o preguntame por precios, pagos o qué incluye.');
      acciones({ whatsapp: `Hola! Quería consultar: ${texto}` }); return; }
    const r = completarBusqueda(r0, hoyAR(), horaAR());
    st.consultorio = null;
    if (r.modo === 'fijo') { st.modo = 'fijo'; if (r.dia_semana) st.dia = r.dia_semana; } else { st.modo = 'horas'; if (r.fecha) st.fecha = r.fecha; }
    if (r.hora !== null) st.hora = r.hora; else if (r.franja) st.hora = r.franja === 'manana' ? 9 : 15;
    st.tipo = r.tipo || 'todos';
    st.dur = duracionDe(texto) || 1;
    if (st.modo === 'fijo' && st.hora >= corte() && st.dur < cfgN('min_horas_fijo_tarde', 2)) st.dur = cfgN('min_horas_fijo_tarde', 2);
    if (st.hora + st.dur > cierre()) st.hora = Math.max(apertura(), cierre() - st.dur);
    pintarBuscador();
    await buscar({ desplazar: false });
    respuesta((dicho ? `${dicho.texto} ` : '') + (st.ultimo
      ? `Busqué ${resumenBusqueda()}: hay ${st.ultimo} ${st.ultimo === 1 ? 'consultorio libre' : 'consultorios libres'}${st.modo === 'fijo' ? ' todas las semanas' : ''}. Te los muestro abajo.`
      : `Busqué ${resumenBusqueda()} y está completo. Abajo te dejo los horarios más cercanos con lugar.`));
  } catch (err) { respuesta(mensajeError(err)); }
  finally { $('#bianki').classList.remove('pensando'); }
};
$$('[data-decir]').forEach((b) => (b.onclick = () => { $('#bk-texto').value = b.textContent; $('#bianki').requestSubmit(); }));
// Dictado por voz (si el navegador lo permite)
const Voz = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
if (Voz) {
  const mic = $('#bk-mic'); mic.classList.remove('oculto');
  mic.onclick = () => {
    const v = new Voz(); v.lang = 'es-AR'; v.interimResults = false; v.maxAlternatives = 1;
    mic.classList.add('escuchando');
    v.onresult = (ev) => { $('#bk-texto').value = ev.results[0][0].transcript; $('#bianki').requestSubmit(); };
    v.onend = v.onerror = () => mic.classList.remove('escuchando');
    v.start();
  };
}
// Ejemplos que van cambiando en el campo vacío
const EJEMPLOS = ['Ej: el jueves a las 17, 2 horas, con sillones', 'Ej: mañana a la mañana con escritorio', 'Ej: fijo los martes a las 15, 2 horas', 'Ej: el sábado a las 10 para un grupo'];
let nEj = 0;
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => {
  const i = $('#bk-texto'); if (document.activeElement === i || i.value) return;
  nEj = (nEj + 1) % EJEMPLOS.length; i.placeholder = EJEMPLOS[nEj];
}, 3500);

// ---------------------------------------------------------------- arranque
$$('[data-modo]').forEach((b) => (b.onclick = () => { st.modo = b.dataset.modo; leerBuscador(); if (st.modo === 'fijo') st.dia = diaSemana(st.fecha) === 7 ? 1 : diaSemana(st.fecha); pintarBuscador(); }));
$('#form-buscar').onsubmit = (e) => { e.preventDefault(); leerBuscador(); buscar(); };
$$('[data-rapida]').forEach((b) => (b.onclick = () => {
  const hoy = hoyAR(), manana = (() => { let f = sumarDias(hoy, 1); if (diaSemana(f) === 7) f = sumarDias(f, 1); return f; })();
  const proximoSabado = (() => { let f = sumarDias(hoy, 1); while (diaSemana(f) !== 6) f = sumarDias(f, 1); return f; })();
  st.modo = 'horas'; st.tipo = 'todos'; st.consultorio = null; st.dur = 1;
  ({
    'hoy-tarde': () => { st.fecha = horaAR() + 1 < cierre() && diaSemana(hoy) !== 7 ? hoy : manana; st.hora = Math.max(15, st.fecha === hoy ? horaAR() + 1 : 15); },
    'manana-manana': () => { st.fecha = manana; st.hora = 9; },
    sabado: () => { st.fecha = proximoSabado; st.hora = 10; st.dur = 2; },
    sillones: () => { st.tipo = 'sillones'; st.hora = Math.max(st.hora, apertura()); },
    grupos: () => { st.tipo = 'grupos'; st.dur = 2; },
    fijo: () => { st.modo = 'fijo'; st.dia = diaSemana(st.fecha) === 7 ? 1 : diaSemana(st.fecha); st.hora = 15; st.dur = 2; },
  })[b.dataset.rapida]();
  if (st.hora >= cierre()) st.hora = cierre() - 1;
  pintarBuscador(); buscar();
}));
const wa = linkWhatsApp(WHATSAPP_AYUDA, 'Hola! Quería consultar por los consultorios de Psico Studios.');
$('#wa-flot').href = wa; $('#pie-wa').href = wa;

try {
  await cargarBase();
  valoresIniciales();
  const desdeDireccion = leerDireccion();
  pintarBuscador();
  pintarPrecios();
  pintarPreguntas();
  pintarConsultorios();
  await buscar({ desplazar: desdeDireccion, guardar: desdeDireccion });
} catch (err) {
  $('#res').innerHTML = `<p class="vacio">${esc(mensajeError(err))}</p>`;
}
