// =====================================================================
// PANTALLA: conecta el motor fijo, el generador y el repo con la página.
// =====================================================================
import { TAM, crearMundo, aplicarAccion, tick, cargarEra, tareaCumplida, NOMBRE_TIPO, cuenta } from './motor.js';
import { eraBase, siguienteEra, resumirEra, PLANTILLAS, describir, promptIA } from './generador.js';
import { crearRepo, commit, irAPunto, irARama, crearRama, traerRegla, fusionar, cadena } from './repo.js';

const CLAVE = 'recursivo.v3'; // cambiar la clave = todos arrancan de cero (pedido de Juani, 20/11)
const GLIFO = { tierra: '', semilla: '🌱', planta: '🌿', arbol: '🌳', casa: '🏠' };
const $ = (s) => document.querySelector(s);
const clon = (x) => structuredClone(x);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let repo, dsl, src, era, mundo, cambios = [], eventos = [];
let accionSel = null, pausado = false, reloj = null, panel = 'era';
let iluminadas = new Set(), leyendo = false;
const MS_TICK = 1500; // un tick cada 1,5 s a velocidad 1 (lento a propósito)
const PISTA = {
  planta: 'Sembrá en tierra (marrón) y esperá unos ticks a que la semilla crezca.',
  arbol: 'Elegí "Plantar árbol" y tocá tierra o una semilla.',
  casa: 'Elegí "Construir casa" y tocá tierra.',
};
const PLURAL = { planta: 'Plantas', arbol: 'Árboles', casa: 'Casas' };
// IA: solo existe dentro de claude.ai (capacidad "sample"). Afuera, null.
let ia = null, usarIA = true, generando = false, descargas = null;
const SIN_IA = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];

async function conectarIA() {
  try { ia = (await window.claude?.use?.('sample')) ?? null; } catch { ia = null; }
  try { descargas = (await window.claude?.use?.('downloads')) ?? null; } catch { descargas = null; }
  renderIA();
}

function renderIA() {
  $('#ia-caja').hidden = !ia;
  $('#ia-nota').textContent = ia
    ? (usarIA ? 'La regla de cada era nueva la inventa Claude.' : 'IA apagada: las reglas salen de la biblioteca.')
    : 'Acá no hay IA: las reglas salen de la biblioteca. Abrilo en claude.ai para que las invente Claude.';
}

// ---------- arranque ----------
function iniciar() {
  const g = leer();
  try {
    if (!g) throw new Error('sin partida guardada');
    repo = g.repo;
    ({ dsl, src, mundo, cambios } = g.trabajo);
    era = cargarEra(src);
  } catch {
    const b = eraBase();
    repo = crearRepo();
    ({ dsl, src, cambios } = b);
    era = cargarEra(src);
    mundo = crearMundo(dsl.semilla);
    commit(repo, snap(), era.nombre);
  }
  construirTablero();
  $('#pausa').onclick = () => { pausado = !pausado; pausado ? detener() : arrancar(); renderVivo(); };
  $('#guardar').onclick = () => { commit(repo, snap(), `Punto a mano (${era.nombre})`); msg('Guardado el punto de control.'); guardar(); renderPanel(); };
  // Dos toques para borrar (el visor de claude.ai no muestra confirm()).
  $('#reiniciar').onclick = () => {
    const b = $('#reiniciar');
    if (b.dataset.seguro) { try { localStorage.removeItem(CLAVE); } catch {} location.reload(); return; }
    b.dataset.seguro = '1'; b.textContent = 'Tocá de nuevo para borrar todo';
    setTimeout(() => { delete b.dataset.seguro; b.textContent = 'Empezar de cero'; }, 4000);
  };
  $('#usar-ia').onchange = (e) => { usarIA = e.target.checked; renderIA(); };
  conectarIA();
  $('#queprobar').onclick = () => $('#dialogo').showModal();
  $('#cerrar').onclick = () => $('#dialogo').close();
  document.querySelectorAll('#pestanas button').forEach((b) => (b.onclick = () => { panel = b.dataset.p; renderPanel(); }));
  $('#panel').addEventListener('click', onPanel);
  arrancar();
  render();
  guardar();
}

function snap() {
  return { era: dsl.era, nombre: era.nombre, src, dsl: clon(dsl), mundo: clon(mundo), cambios: clon(cambios) };
}

// ---------- reloj ----------
function arrancar() { detener(); if (!pausado && !leyendo) reloj = setInterval(paso, MS_TICK / era.velocidad); }
function detener() { clearInterval(reloj); reloj = null; }

function paso() {
  try {
    const ev = tick(mundo, era);
    iluminadas = new Set(ev.celdas);
    eventos.push(...ev);
    if (eventos.length > 200) eventos = eventos.slice(-120);
    if (ev.length) $('#estado').textContent = `⚡ ${ev[ev.length - 1].msg}`;
  } catch (e) {
    pausado = true; detener();
    msg(`La regla de esta era falló: ${e.message}. Pausé el juego.`);
    render(); return;
  }
  if (chequear()) return;
  renderVivo();
  if (panel === 'log') renderPanel();
}

// ---------- acciones y cambio de era ----------
function accion(i) {
  if (generando) return msg('Esperá: se está escribiendo la era nueva.');
  if (!accionSel) return msg('Primero elegí una acción, abajo del tablero.');
  const r = aplicarAccion(mundo, i, accionSel);
  if (!r.ok) return msg(r.motivo);
  msg(`${accionSel.nombre} en ${i % TAM + 1},${Math.floor(i / TAM) + 1}.`);
  if (!chequear()) { renderVivo(); guardar(); }
}

// Disparadores: tarea cumplida o cupo de acciones lleno.
function chequear() {
  if (generando) return true;
  if (tareaCumplida(mundo, era)) { avanzar('tarea'); return true; }
  if (mundo.acciones >= era.cupo) { avanzar('cupo'); return true; }
  return false;
}

// Le pide a Claude la regla nueva. Devuelve {propuesta} o {nota} si no se pudo.
async function pedirReglaIA(resumen) {
  $('#tablero').classList.add('pensando');
  msg('Claude está escribiendo la regla de la próxima era…');
  try {
    const propuesta = await ia.json(promptIA(dsl, resumen), { cache: false });
    if (!propuesta || typeof propuesta !== 'object') return { nota: 'La IA no devolvió una regla: usé la biblioteca.' };
    return { propuesta };
  } catch (e) {
    if (SIN_IA.includes(e?.code)) { ia = null; renderIA(); return { nota: 'La IA no está permitida acá: usé la biblioteca.' }; }
    if (e?.code === 'rate_limited') return { nota: 'Llegaste al límite de uso de Claude por ahora: usé la biblioteca.' };
    return { nota: 'La IA no respondió bien esta vez: usé la biblioteca.' };
  } finally {
    $('#tablero').classList.remove('pensando');
  }
}

async function avanzar(motivo) {
  if (generando) return;
  generando = true;
  detener();
  const resumen = resumirEra(mundo);
  let r = null, nota = null;
  if (ia && usarIA) {
    const res = await pedirReglaIA(resumen);
    nota = res.nota ?? null;
    if (res.propuesta) {
      try { r = siguienteEra(dsl, resumen, era.cupo, res.propuesta); }
      catch (e) { nota = `El código de la IA no pasó la prueba (${e.message}): usé la biblioteca.`; }
    }
  }
  if (!r) {
    try {
      r = siguienteEra(dsl, resumen, era.cupo);
    } catch (e) {
      // La era nueva no pasó la prueba: se sigue con la actual y se reinicia el cupo.
      mundo.acciones = 0; mundo.conteo = {};
      generando = false;
      msg(`No pude armar la era siguiente (${e.message}). Sigo en esta.`);
      arrancar(); render(); guardar(); return;
    }
  }
  if (nota) r.cambios.push(nota);
  generando = false;
  dsl = r.dsl; src = r.src; era = cargarEra(r.src); cambios = r.cambios; // recarga en caliente
  mundo = lugarNuevo(mundo);
  accionSel = null;
  commit(repo, snap(), `${r.nombre} (${motivo === 'tarea' ? 'tarea cumplida' : 'cupo lleno'})`);
  panel = 'era';
  msg(`${motivo === 'tarea' ? 'Cumpliste la tarea' : 'Se acabaron las acciones'}. Entró ${r.nombre}.`);
  avisoEra(motivo);
  render(); guardar();
}

// Cada puerta es un lugar nuevo: el terreno vuelve a estar vacío (si no, lo
// de antes cumpliría la tarea nueva sola). El reloj y el azar siguen corriendo.
function lugarNuevo(m) {
  const n = crearMundo(m.rs);
  n.t = m.t;
  iluminadas = new Set();
  return n;
}

// Cartel grande en el cambio de era. El reloj queda frenado hasta "Seguir".
function avisoEra(motivo) {
  const a = $('#aviso');
  const [regla, ...resto] = cambios;
  const puerta = resto.find((c) => c.startsWith('Cruzaste la puerta'));
  const otros = resto.filter((c) => c !== puerta);
  a.innerHTML = `<p class="nota">${motivo === 'tarea' ? '¡Cumpliste la tarea!' : 'Se acabaron las acciones de la era.'}</p>
    ${puerta ? `<p class="puerta">🚪 ${esc(puerta)}</p>` : ''}
    <b>${esc(era.nombre)}</b>
    <p class="regla-nueva">${esc(regla)}</p>
    <ul>${otros.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    <button>Seguir</button>`;
  a.hidden = false;
  leyendo = true; detener();
  $('#tablero').classList.add('cambio');
  setTimeout(() => $('#tablero').classList.remove('cambio'), 1200);
  a.querySelector('button').onclick = () => { a.hidden = true; leyendo = false; arrancar(); renderVivo(); };
}

// ---------- tiempo tipo git ----------
function cargarDesde(c) {
  detener();
  dsl = clon(c.dsl); src = c.src; era = cargarEra(src); mundo = clon(c.mundo); cambios = clon(c.cambios);
  accionSel = null; eventos = []; panel = 'tiempo';
  arrancar(); render(); guardar();
}

function onPanel(e) {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.ir) {
      const c = irAPunto(repo, b.dataset.ir);
      cargarDesde(c);
      msg(`Volviste a "${c.msg}". Estás en un punto suelto: si seguís jugando, creá una rama para no perderlo de vista.`);
    } else if (b.dataset.rama) {
      cargarDesde(irARama(repo, b.dataset.rama));
      msg(`Estás en la rama ${b.dataset.rama}.`);
    } else if (b.dataset.accion === 'rama') {
      const n = $('#nueva-rama').value.trim();
      crearRama(repo, n);
      msg(`Rama "${n}" creada acá. Lo que sigue queda en ella.`);
    } else if (b.dataset.accion === 'traer') {
      const [cid, rid] = ($('#sel-regla')?.value || '').split('|');
      if (!cid) return msg('No hay reglas para traer.');
      traerRegla(dsl, repo.commits[cid].dsl, rid, cid);
      msg(`Traída la regla "${rid}" de ${cid}. Entra en la próxima era.`);
    } else if (b.dataset.accion === 'fusion') {
      const n = $('#sel-fusion')?.value;
      if (!n) return msg('No hay otra rama para fusionar.');
      const k = fusionar(dsl, repo.commits[repo.ramas[n]].dsl, n);
      msg(k ? `Sumadas ${k} reglas de la rama ${n}. Pueden entrar desde la próxima era.` : `La rama ${n} no tenía reglas nuevas.`);
    } else if (b.dataset.accion === 'exportar') {
      return exportar();
    } else return;
    guardar(); renderPanel();
  } catch (err) { msg(err.message); }
}

// Un solo archivo con todo: repo (puntos y ramas), world_dsl y el código de esta era.
async function exportar() {
  const nombre = `recursivo-era${dsl.era}.json`;
  const texto = JSON.stringify({ world_dsl: dsl, era_js: src, repo }, null, 2);
  if (descargas) {
    try { await descargas.save({ filename: nombre, data: texto }); msg(`Guardado ${nombre}.`); }
    catch { msg('No se guardó el archivo.'); }
    return;
  }
  bajar(nombre, texto);
  msg(`Bajado ${nombre}: el repo, world_dsl y el código de esta era.`);
}

function bajar(nombre, texto) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: 'text/plain' }));
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- guardado (en este navegador) ----------
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify({ repo, trabajo: { dsl, src, mundo, cambios } })); } catch {}
}
function leer() {
  try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; }
}

function msg(t) {
  $('#estado').textContent = t;
  eventos.push({ t: mundo.t, msg: t, regla: 'vos' });
}

// ---------- dibujo ----------
function construirTablero() {
  const t = $('#tablero');
  for (let i = 0; i < TAM * TAM; i++) {
    const b = document.createElement('button');
    b.className = 'c';
    b.onclick = () => accion(i);
    t.appendChild(b);
  }
}

function renderVivo() {
  $('#era-nombre').textContent = `Estás en: ${dsl.lugar ?? 'Habitación'} · ${era.nombre}`;
  const { tipo, n } = era.tarea;
  const tengo = tipo ? cuenta(mundo.grid, tipo) : 0;
  $('#tarea').textContent = era.tarea.texto;
  $('#tarea-avance').textContent = tipo ? `${PLURAL[tipo] ?? tipo}: ${tengo} de ${n}` : '';
  $('#pista').textContent = PISTA[tipo] ?? '';
  const quedan = Math.max(0, era.cupo - mundo.acciones);
  $('#progreso').textContent = `O se pasa sola cuando gastes las acciones: te quedan ${quedan} de ${era.cupo}.`;
  $('#barra').style.width = `${Math.min(100, (100 * mundo.acciones) / era.cupo)}%`;
  $('#regla-era').textContent = cambios[0] ?? '';
  $('#pausa').textContent = pausado ? 'Seguir el tiempo' : 'Pausar el tiempo';
  const celdas = $('#tablero').children;
  for (let i = 0; i < celdas.length; i++) {
    const c = mundo.grid[i], b = celdas[i];
    b.className = `c ${c.tipo}${c.mojada > 0 ? ' mojada' : ''}${iluminadas.has(i) ? ' regla' : ''}`;
    b.textContent = GLIFO[c.tipo];
    b.title = `${NOMBRE_TIPO[c.tipo]}${c.vida ? `, vida ${c.vida}` : ''}${c.mojada ? ', mojada' : ''}`;
  }
}

function render() {
  renderVivo();
  const barra = $('#acciones');
  barra.innerHTML = '';
  for (const a of era.acciones) {
    const b = document.createElement('button');
    b.textContent = a.nombre;
    if (accionSel && accionSel.id === a.id) b.className = 'sel';
    b.onclick = () => { accionSel = a; msg(`${a.nombre}: tocá una celda de ${a.desde.map((t) => NOMBRE_TIPO[t]).join(' o ')}.`); render(); };
    barra.appendChild(b);
  }
  renderPanel();
}

function renderPanel() {
  document.querySelectorAll('#pestanas button').forEach((b) => b.classList.toggle('sel', b.dataset.p === panel));
  const vistas = { era: vistaEra, log: vistaLog, tiempo: vistaTiempo, codigo: vistaCodigo };
  $('#panel').innerHTML = vistas[panel]();
}

function vistaEra() {
  const latentes = dsl.latentes.filter((l) => !l.materializada);
  const recorrido = (dsl.recorrido ?? ['Habitación']).join(' → ');
  return `<h3>Por dónde pasaste</h3><p>${esc(recorrido)}</p>
  <h3>Qué cambió al entrar en esta era</h3><ul>${cambios.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
  <h3>Reglas que ya están en el código</h3><ul>${dsl.activas.map((a) => `<li>${esc(PLANTILLAS[a.plantilla].texto(a.params))}</li>`).join('')}</ul>
  <h3>Reglas latentes (esperan un patrón tuyo)</h3><ul>${latentes.map((l) => `<li><b>${esc(l.plantilla === 'ia' ? l.params.titulo : PLANTILLAS[l.plantilla].titulo)}</b>: si ${esc(describir(l.cond))}</li>`).join('') || '<li>Ninguna: la próxima la inventa el generador.</li>'}</ul>`;
}

function vistaLog() {
  const filas = eventos.slice(-40).reverse().map((e) => `<li><code>t${e.t}</code> <b>${esc(e.regla || 'mundo')}</b>: ${esc(e.msg)}</li>`);
  return `<p class="nota">Lo más nuevo arriba. Cada línea dice qué regla lo causó.</p><ol class="log">${filas.join('') || '<li>Todavía nada.</li>'}</ol>`;
}

function vistaTiempo() {
  const puntos = cadena(repo).map((c) => `<li class="${c.id === repo.actual ? 'aca' : ''}"><code>${c.id}</code> ${esc(c.msg)} <button data-ir="${c.id}">Ir acá</button></li>`).join('');
  const ramas = Object.entries(repo.ramas).map(([n, id]) => `<li>${esc(n)} → <code>${id}</code> <button data-rama="${esc(n)}">Ir</button></li>`).join('');
  const reglas = Object.values(repo.commits)
    .flatMap((c) => [...c.dsl.activas, ...c.dsl.latentes].map((r) => `<option value="${c.id}|${esc(r.id)}">${c.id} · ${esc(r.id)}</option>`))
    .join('');
  const otras = Object.keys(repo.ramas).filter((n) => repo.head.rama !== n).map((n) => `<option>${esc(n)}</option>`).join('');
  return `<p class="nota">Estás en ${repo.head.rama ? `la rama <b>${esc(repo.head.rama)}</b>` : 'un punto suelto (sin rama)'}. Cada cambio de era guarda un punto.</p>
  <h3>Historia</h3><ol class="log">${puntos}</ol>
  <h3>Ramas</h3><ul>${ramas}</ul>
  <div class="fila"><input id="nueva-rama" maxlength="30" placeholder="nombre de rama"><button data-accion="rama">Crear rama acá</button></div>
  <h3>Traer una regla de otro punto</h3>
  <div class="fila"><select id="sel-regla">${reglas}</select><button data-accion="traer">Traer</button></div>
  <h3>Fusionar otra rama</h3>
  <div class="fila"><select id="sel-fusion">${otras}</select><button data-accion="fusion">Fusionar</button></div>
  <h3>Exportar</h3><button data-accion="exportar">Guardar repo, world_dsl y era</button>`;
}

function vistaCodigo() {
  const c = repo.commits[repo.actual];
  const anterior = c?.padre ? repo.commits[c.padre]?.src : null;
  const viejas = new Set((anterior ?? '').split('\n'));
  const lineas = src.split('\n').map((l) => `<span class="${anterior && !viejas.has(l) ? 'nuevo' : ''}">${esc(l)}</span>`).join('\n');
  return `<p class="nota">El código que corre esta era. <span class="nuevo">En verde</span>, lo que no estaba en el punto anterior.</p><pre class="codigo">${lineas}</pre>`;
}

iniciar();
