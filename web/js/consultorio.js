// Ficha de un consultorio: fotos, qué incluye, política de reserva y tarjeta para elegir
// día, hora y duración con el total y el botón para reservar (por horas o fijo).
import { crearCliente, esDemo, esc, pesos, hoyAR, horaAR, sumarDias, diaSemana, fechaLarga, horaTxt, rangos, precioHora, mensajeError, linkWhatsApp } from './comun.js';
import { WHATSAPP_AYUDA } from './config.js';
import { CATALOGO, INCLUYE, POLITICA, personas } from './catalogo.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const foto = (f) => `img/consultorios/${f}.jpg`;
const demo = () => (esDemo() ? '&demo' : '');
const DIAS_PL = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
const COMUNES = [['espacio-a', 'Recepción'], ['espacio-c', 'Sala de espera'], ['espacio-b', 'El edificio, en pleno Microcentro']];

const q = new URLSearchParams(location.search);
const id = Number(q.get('c'));
const sb = await crearCliente();
const st = { cfg: {}, precios: [], libres: new Map(), cargado: new Set(), fijo: new Map(), modo: q.get('m') === 'fijo' ? 'fijo' : 'horas',
  fecha: null, dia: 1, hora: 15, dur: 1 };
const cfgN = (k, d) => Number(st.cfg[k] ?? d);
const apertura = () => cfgN('hora_apertura', 8), cierre = () => cfgN('hora_cierre', 21), corte = () => cfgN('hora_fin_manana', 13);
const horasDe = (h, n) => Array.from({ length: n }, (_, i) => h + i);
const precioDe = (mod, hs, f) => hs.reduce((t, h) => t + precioHora(st.precios, st.cfg, mod, h, f), 0);
function fechaMaxima() {
  const [a, m] = hoyAR().split('-').map(Number);
  return new Date(Date.UTC(a, m - 1 + cfgN('meses_reserva_maximo', 2), 0)).toISOString().slice(0, 10);
}
const inicioFijo = (d) => { let f = sumarDias(hoyAR(), 1); while (diaSemana(f) !== d) f = sumarDias(f, 1); return f; };

// ---------------------------------------------------------------- contenido de la ficha
const d = CATALOGO[id];
let fotos = [];
function pintarFicha(c) {
  const nombre = d?.corto || c?.nombre || 'Consultorio';
  document.title = `${nombre} por hora en el Microcentro | Psico Studios`;
  fotos = [...(d?.fotos || []).map((f, i) => [f, `${nombre}, foto ${i + 1}`]), ...COMUNES];
  $('#galeria').innerHTML = fotos.slice(0, 5).map(([f, t], i) => `<button type="button" class="g${i}" data-foto="${i}" aria-label="Ver foto: ${esc(t)}">
      <img src="${foto(i === 0 ? f : f + '-chica')}" alt="${esc(t)}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></button>`).join('')
    + `<button type="button" class="ver-todas" data-foto="0">Ver las ${fotos.length} fotos</button>`;
  $$('[data-foto]').forEach((b) => (b.onclick = () => abrirVisor(Number(b.dataset.foto))));
  $('#nombre').innerHTML = `${esc(nombre)} <span>· Piso 7</span>`;
  $('#sub').textContent = `${d ? personas(d.capacidad) : ''}${d?.metros ? ' · ' + d.metros : ''} · Microcentro, Buenos Aires`;
  $('#lema').textContent = d?.lema || '';
  const muebles = (d?.muebles || []).filter((m) => !/aire acondicionado/i.test(m));
  $('#incluye').innerHTML = [...muebles, ...INCLUYE].map((x) => `<li>${esc(x)}</li>`).join('');
}
function pintarPolitica() {
  $('#politica').innerHTML = `<p><strong>Por horas.</strong> ${POLITICA.horas.map(esc).join(' ')}</p>
    <p><strong>Horario fijo.</strong> ${POLITICA.fijo.map(esc).join(' ').replace(' del 1 al 10 ', ` del 1 al ${esc(st.cfg.dia_limite_pago_fijo || 10)} `)}</p>`;
}
// Visor de fotos a pantalla completa
let actual = 0;
function abrirVisor(i) {
  actual = i;
  const pintar = () => {
    const [f, t] = fotos[actual];
    $('#visor-in').innerHTML = `<img src="${foto(f)}" alt="${esc(t)}"><p>${esc(t)} · ${actual + 1} de ${fotos.length}</p>
      <button type="button" class="nav ant" aria-label="Foto anterior">‹</button><button type="button" class="nav sig" aria-label="Foto siguiente">›</button>
      <button type="button" class="cerrar" aria-label="Cerrar">×</button>`;
    $('#visor-in .ant').onclick = () => { actual = (actual - 1 + fotos.length) % fotos.length; pintar(); };
    $('#visor-in .sig').onclick = () => { actual = (actual + 1) % fotos.length; pintar(); };
    $('#visor-in .cerrar').onclick = cerrarVisor;
  };
  pintar();
  $('#visor').classList.remove('oculto');
}
function cerrarVisor() { $('#visor').classList.add('oculto'); }
$('#visor').addEventListener('click', (e) => { if (e.target.id === 'visor') cerrarVisor(); });
document.addEventListener('keydown', (e) => {
  if ($('#visor').classList.contains('oculto')) return;
  if (e.key === 'Escape') cerrarVisor();
  if (e.key === 'ArrowRight') $('#visor-in .sig')?.click();
  if (e.key === 'ArrowLeft') $('#visor-in .ant')?.click();
});

// ---------------------------------------------------------------- disponibilidad de este consultorio
async function asegurar(desde, hasta) {
  let falta = false;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) if (!st.cargado.has(f)) { falta = true; break; }
  if (!falta) return;
  const { data, error } = await sb.rpc('disponibilidad', { p_desde: desde, p_hasta: hasta });
  if (error) throw error;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) { st.cargado.add(f); st.libres.set(f, new Set()); }
  for (const r of data) if (r.consultorio_id === id) st.libres.get(r.fecha).add(r.hora);
}
async function asegurarFijo(dia) {
  if (st.fijo.has(dia)) return;
  const { data, error } = await sb.rpc('disponibilidad_fijo', { p_dia: dia, p_desde: inicioFijo(dia) });
  if (error) throw error;
  st.fijo.set(dia, new Set(data.filter((r) => r.consultorio_id === id).map((r) => r.hora)));
}

// ---------------------------------------------------------------- tarjeta para reservar
function pintarCampos() {
  $$('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === st.modo));
  $('#c-fecha').classList.toggle('oculto', st.modo === 'fijo');
  $('#c-dia').classList.toggle('oculto', st.modo !== 'fijo');
  $('#r-fecha').min = hoyAR(); $('#r-fecha').max = fechaMaxima(); $('#r-fecha').value = st.fecha;
  $('#r-dia').value = String(st.dia);
  $('#r-hora').innerHTML = horasDe(apertura(), cierre() - apertura()).map((h) => `<option value="${h}">${horaTxt(h)}</option>`).join('');
  $('#r-hora').value = String(st.hora); $('#r-dur').value = String(st.dur);
}
function leerCampos() {
  st.fecha = $('#r-fecha').value || st.fecha; st.dia = Number($('#r-dia').value);
  st.hora = Number($('#r-hora').value); st.dur = Number($('#r-dur').value);
}
function boton(habilitado, texto, href) {
  const b = $('#btn-reservar');
  b.textContent = texto;
  b.href = habilitado ? href : '#';
  b.setAttribute('aria-disabled', String(!habilitado));
  b.style.opacity = habilitado ? '' : '.45';
  b.style.pointerEvents = habilitado ? '' : 'none';
}
async function actualizar() {
  leerCampos();
  const hs = horasDe(st.hora, st.dur).filter((h) => h < cierre());
  const hoy = hoyAR();
  try {
    if (st.modo === 'horas') {
      const f = st.fecha;
      $('#precio').innerHTML = `${pesos(precioHora(st.precios, st.cfg, 'suelta', st.hora, f))} <small>la hora</small>`;
      if (diaSemana(f) === 7 || f > fechaMaxima() || f < hoy) {
        $('#resumen').innerHTML = '';
        $('#estado').innerHTML = `<div class="estado no">${diaSemana(f) === 7 ? 'Los domingos está cerrado.' : `Se puede reservar desde hoy hasta el ${esc(fechaLarga(fechaMaxima()).toLowerCase())}.`}</div>`;
        return boton(false, 'Elegí otro día');
      }
      await asegurar(f, [sumarDias(f, 6), fechaMaxima()].sort()[0]);
      const libre = hs.length === st.dur && hs.every((h) => st.libres.get(f)?.has(h));
      const total = precioDe('suelta', hs, f);
      $('#resumen').innerHTML = `<div class="fila"><span>Cuándo</span><b>${esc(fechaLarga(f))}</b></div>
        <div class="fila"><span>Horario</span><b>${esc(rangos(hs))}</b></div>
        <div class="fila"><span>Consultorio, ${hs.length} h</span><b>${pesos(total)}</b></div>
        <div class="fila total"><span>Total</span><span>${pesos(total)}</span></div>`;
      if (libre) {
        $('#estado').innerHTML = '<div class="estado ok">✓ Libre en ese horario</div>';
        boton(true, `Reservar ${rangos(hs)}`, `reservar.html?p=${encodeURIComponent(`${f}.${id}.${hs.join(',')}`)}${demo()}#reservar`);
      } else {
        const otras = horasDe(apertura(), cierre() - apertura()).filter((h) => h !== st.hora && horasDe(h, st.dur).every((x) => x < cierre() && st.libres.get(f)?.has(x)))
          .sort((a, b) => Math.abs(a - st.hora) - Math.abs(b - st.hora)).slice(0, 4).sort((a, b) => a - b);
        const dias = [];
        for (let x = sumarDias(f, 1); dias.length < 2 && x <= sumarDias(f, 6) && x <= fechaMaxima(); x = sumarDias(x, 1)) {
          if (diaSemana(x) !== 7 && hs.every((h) => st.libres.get(x)?.has(h))) dias.push(x);
        }
        $('#estado').innerHTML = `<div class="estado no">Ocupado en ese horario.${otras.length || dias.length ? ' Libre:' : ''}
          <div class="alternativas">${otras.map((h) => `<button type="button" class="btn btn-borde btn-chico" data-hora="${h}">${horaTxt(h)}</button>`).join('')}
          ${dias.map((x) => `<button type="button" class="btn btn-borde btn-chico" data-fecha="${x}">${esc(fechaLarga(x))}</button>`).join('')}</div></div>`;
        boton(false, 'Elegí otro horario');
      }
      $('#nota-res').textContent = POLITICA.corta;
    } else {
      const dia = st.dia;
      await asegurarFijo(dia);
      const semanal = precioDe('fijo', hs, hoy), suelto = precioDe('suelta', hs, hoy);
      $('#precio').innerHTML = `${pesos(precioHora(st.precios, st.cfg, 'fijo', st.hora, hoy))} <small>la hora, todas las semanas</small>`;
      const minTarde = cfgN('min_horas_fijo_tarde', 2);
      const corto = hs.some((h) => h >= corte()) && hs.length < minTarde;
      const libre = !corto && hs.length === st.dur && hs.every((h) => st.fijo.get(dia)?.has(h));
      $('#resumen').innerHTML = `<div class="fila"><span>Cuándo</span><b>Todos los ${DIAS_PL[dia]}</b></div>
        <div class="fila"><span>Horario</span><b>${esc(rangos(hs))}</b></div>
        <div class="fila"><span>Desde</span><b>${esc(fechaLarga(inicioFijo(dia)))}</b></div>
        <div class="fila total"><span>Por semana</span><span>${pesos(semanal)}</span></div>
        ${suelto > semanal ? `<div class="fila"><span>Ahorrás por mes</span><b style="color:var(--verde)">${pesos((suelto - semanal) * 4)}</b></div>` : ''}`;
      if (corto) {
        $('#estado').innerHTML = `<div class="estado no">Por la tarde el horario fijo es de ${minTarde} horas seguidas como mínimo.
          <div class="alternativas"><button type="button" class="btn btn-borde btn-chico" data-dur="${minTarde}">Elegir ${minTarde} horas</button></div></div>`;
        boton(false, 'Elegí más horas');
      } else if (libre) {
        $('#estado').innerHTML = '<div class="estado ok">✓ Libre todas las semanas en ese horario</div>';
        boton(true, 'Quiero este horario fijo', `reservar.html?fijo=${dia}&h=${hs.join(',')}&c=${id}${demo()}#reservar`);
      } else {
        const otras = horasDe(apertura(), cierre() - apertura()).filter((h) => h !== st.hora && horasDe(h, st.dur).every((x) => x < cierre() && st.fijo.get(dia)?.has(x)))
          .sort((a, b) => Math.abs(a - st.hora) - Math.abs(b - st.hora)).slice(0, 5).sort((a, b) => a - b);
        $('#estado').innerHTML = `<div class="estado no">No está libre todas las semanas en ese horario.${otras.length ? ' Los ' + DIAS_PL[dia] + ' hay lugar a estas horas:' : ''}
          <div class="alternativas">${otras.map((h) => `<button type="button" class="btn btn-borde btn-chico" data-hora="${h}">${horaTxt(h)}</button>`).join('')}</div></div>`;
        boton(false, 'Elegí otro horario');
      }
      $('#nota-res').textContent = `Se paga por mes, por adelantado, del 1 al ${st.cfg.dia_limite_pago_fijo || 10}.`;
    }
  } catch (err) {
    $('#estado').innerHTML = `<div class="estado no">${esc(mensajeError(err))}</div>`;
    boton(false, 'Reservar');
  }
  $$('#estado [data-hora]').forEach((b) => (b.onclick = () => { st.hora = Number(b.dataset.hora); pintarCampos(); actualizar(); }));
  $$('#estado [data-fecha]').forEach((b) => (b.onclick = () => { st.fecha = b.dataset.fecha; pintarCampos(); actualizar(); }));
  $$('#estado [data-dur]').forEach((b) => (b.onclick = () => { st.dur = Number(b.dataset.dur); pintarCampos(); actualizar(); }));
}
$$('[data-modo]').forEach((b) => (b.onclick = () => {
  leerCampos(); st.modo = b.dataset.modo;
  if (st.modo === 'fijo') { st.dia = diaSemana(st.fecha) === 7 ? 1 : diaSemana(st.fecha); if (st.hora >= corte() && st.dur < cfgN('min_horas_fijo_tarde', 2)) st.dur = cfgN('min_horas_fijo_tarde', 2); }
  pintarCampos(); actualizar();
}));
['#r-fecha', '#r-dia', '#r-hora', '#r-dur'].forEach((s) => $(s).addEventListener('change', actualizar));

// ---------------------------------------------------------------- arranque
$('#wa-flot').href = linkWhatsApp(WHATSAPP_AYUDA, `Hola! Quería consultar por el ${d?.corto || 'consultorio'} de Psico Studios.`);
// "Volver" mantiene la búsqueda que traía
const vuelta = new URLSearchParams(location.search); vuelta.delete('c');
$('#volver').href = `./${vuelta.toString() ? '?' + vuelta.toString().replace('demo=', 'demo') : ''}#resultados`;
try {
  if (!d) throw new Error('No encontramos ese consultorio.');
  const [c, p, k] = await Promise.all([
    sb.from('config').select('clave, valor'),
    sb.from('precios').select('modalidad, franja, valor, vigente_desde'),
    sb.from('consultorios').select('id, nombre, activo, online').eq('id', id),
  ]);
  const error = c.error || p.error || k.error;
  if (error) throw error;
  st.cfg = Object.fromEntries(c.data.map((r) => [r.clave, r.valor]));
  st.precios = p.data;
  pintarFicha(k.data?.[0]);
  pintarPolitica();
  // Lo que traía la búsqueda, o el próximo horario razonable
  const hoy = hoyAR();
  let f = /^\d{4}-\d{2}-\d{2}$/.test(q.get('f') || '') ? q.get('f') : (horaAR() + 1 < cierre() && diaSemana(hoy) !== 7 ? hoy : sumarDias(hoy, 1));
  if (diaSemana(f) === 7) f = sumarDias(f, 1);
  st.fecha = f;
  st.hora = /^\d{1,2}$/.test(q.get('h') || '') ? Number(q.get('h')) : (f === hoy ? Math.max(apertura(), horaAR() + 1) : 15);
  st.dur = /^[1-4]$/.test(q.get('d') || '') ? Number(q.get('d')) : 1;
  st.dia = /^[1-6]$/.test(q.get('ds') || '') ? Number(q.get('ds')) : (diaSemana(f) === 7 ? 1 : diaSemana(f));
  if (st.hora >= cierre()) st.hora = cierre() - 1;
  pintarCampos();
  await actualizar();
} catch (err) {
  $('#nombre').textContent = mensajeError(err);
}
