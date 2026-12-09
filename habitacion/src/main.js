// =====================================================================
// PANTALLA v5: cámara fija desde un costado, cuarto a oscuras, luz de la lámpara.
// Controles de tanque: ← → giran, ↑ ↓ avanzan/retroceden. "Actuar" usa lo que mirás.
// El inventario es una pantalla aparte.
// =====================================================================
import { nuevoJuego, entrarCuarto, objetosVisibles, tomar, guardar, dejar, combinar, usarObjeto, salir, cargarCuarto, OBJETOS, CUPO_BOLSO, MESA } from './juego.js';

const CLAVE = 'habitacion.v1';
const ICONO = {
  mesa: '🛠️', lampara: '💡', tabla: '🪵', clavo: '📌', alambre: '〰️', llave: '🗝️', cuerda: '🪢',
  agua: '💧', planta: '🪴', caja: '📦', estante: '🗄️', ganzua: '🔧', gancho: '🪝', escalera: '🪜',
  soga: '🧶', planta_regada: '🌱',
};
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nombre = (tipo) => OBJETOS[tipo].nombre;

// Espacio del cuarto en % (la pared va de 0 a 24; el piso de 24 a 96).
const SUELO = { x0: 4, x1: 96, y0: 24, y1: 96 };
const VEL = 26;            // % por segundo al avanzar
const GIRO = 2.6;          // radianes por segundo al girar
const YO = { hw: 3.5, hh: 4 };
const CAJA = { hw: 10, hh: 11 }, MESA_CAJA = { hw: 17, hh: 11 };
const ALCANCE = 16;        // hasta dónde llega "Actuar"
const CONO = 0.9;          // qué tan de frente tiene que estar la cosa (radianes)

let j;
let yo = { x: 50, y: 74, ang: -Math.PI / 2 }; // ang: hacia dónde mira (−π/2 = hacia la pared)
let mantener = {};         // teclas apretadas
let inventarioAbierto = false, combinando = false, sel = null;
let ultimo = performance.now();

function leer() { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } }
function guardarPartida() { try { localStorage.setItem(CLAVE, JSON.stringify(j)); } catch {} }

// ---------- cuarto: proyección (perspectiva simple) ----------
// y chico = fondo (más chico), y grande = frente (más grande).
function proy(x, y) {
  const t = Math.max(0, Math.min(1, (y - SUELO.y0) / (SUELO.y1 - SUELO.y0)));
  return { sx: 50 + (x - 50) * (0.62 + 0.38 * t), sy: 40 + t * 52, sc: 0.62 + 0.5 * t };
}

// ---------- colisiones ----------
function obstaculos() {
  return objetosVisibles(j).filter((o) => o.x !== undefined).map((o) => ({ x: o.x, y: o.y, ...(OBJETOS[o.tipo].fija ? MESA_CAJA : CAJA) }));
}
function libre(x, y) {
  if (x < SUELO.x0 || x > SUELO.x1 || y < SUELO.y0 || y > SUELO.y1) return false;
  return obstaculos().every((o) => Math.abs(o.x - x) > o.hw + YO.hw || Math.abs(o.y - y) > o.hh + YO.hh);
}

function iniciar() {
  j = leer() || nuevoJuego(Math.floor(Math.random() * 1e6) + 1);
  if (!j.cuartos[j.actual]) entrarCuarto(j, j.actual);
  ubicarYo();
  $('#queprobar').onclick = () => $('#dialogo').showModal();
  $('#cerrar').onclick = () => $('#dialogo').close();
  $('#reiniciar').onclick = () => {
    const b = $('#reiniciar');
    if (b.dataset.seguro) { try { localStorage.removeItem(CLAVE); } catch {} location.reload(); return; }
    b.dataset.seguro = '1'; b.textContent = 'Tocá de nuevo para borrar todo';
    setTimeout(() => { delete b.dataset.seguro; b.textContent = 'Empezar de cero'; }, 4000);
  };
  $('#inv').onclick = () => abrirInventario(!inventarioAbierto);
  $('#cerrar-inv').onclick = () => abrirInventario(false);
  $('#actuar').onclick = actuar;
  document.querySelectorAll('.mando [data-tecla]').forEach((b) => {
    const sub = (e) => { e.preventDefault(); mantener[b.dataset.tecla] = true; };
    const baja = () => { mantener[b.dataset.tecla] = false; };
    b.addEventListener('pointerdown', sub);
    b.addEventListener('pointerup', baja);
    b.addEventListener('pointerleave', baja);
    b.addEventListener('pointercancel', baja);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') { if (!inventarioAbierto) { e.preventDefault(); actuar(); } return; }
    if (e.key === 'i' || e.key === 'I') { abrirInventario(!inventarioAbierto); return; }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); mantener[e.key] = true; }
  });
  document.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) mantener[e.key] = false; });
  requestAnimationFrame(bucle);
  render();
}

// Al entrar, el personaje aparece en un lugar libre.
function ubicarYo() {
  if (libre(yo.x, yo.y)) return;
  for (let r = 2; r < 60; r += 2) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, x = 50 + Math.cos(a) * r, y = 74 + Math.sin(a) * r;
    if (libre(x, y)) { yo = { ...yo, x, y }; return; }
  }
}

// ---------- movimiento de tanque ----------
function bucle(t) {
  const dt = Math.min(0.05, (t - ultimo) / 1000);
  ultimo = t;
  if (!inventarioAbierto) {
    if (mantener.ArrowLeft) yo.ang -= GIRO * dt;
    if (mantener.ArrowRight) yo.ang += GIRO * dt;
    let v = 0;
    if (mantener.ArrowUp) v = 1;
    if (mantener.ArrowDown) v = -1;
    if (v) {
      const s = v * VEL * dt;
      const mx = Math.cos(yo.ang) * s, my = Math.sin(yo.ang) * s;
      if (libre(yo.x + mx, yo.y)) yo.x += mx;
      if (libre(yo.x, yo.y + my)) yo.y += my;
    }
    pintarYo();
    pintarLuz();
    actualizarPrompt();
  }
  requestAnimationFrame(bucle);
}

function pintarYo() {
  const p = proy(yo.x, yo.y);
  const el = $('#yo');
  el.style.left = `${p.sx}%`;
  el.style.top = `${p.sy}%`;
  el.style.transform = `translate(-50%, -100%) scale(${p.sc})`;
  el.querySelector('.mira').style.transform = `rotate(${yo.ang + Math.PI / 2}rad)`;
}

// La luz: la lámpara encendida alumbra mucho; apagada, sólo lo de cerca.
function pintarLuz() {
  const est = j.estado[j.actual];
  const radio = est.lamparaEncendida ? 46 : 24;
  const p = proy(yo.x, yo.y);
  const luz = $('#luz');
  luz.style.background = `radial-gradient(ellipse ${radio}% ${radio * 0.7}% at ${p.sx}% ${p.sy - 6}%, rgba(0,0,0,0) 0 55%, rgba(0,0,0,.94) 100%)`;
  // Las cosas fuera de la luz no se ven.
  document.querySelectorAll('#piezas .pieza').forEach((el) => {
    const q = proy(Number(el.dataset.x), Number(el.dataset.y));
    const d = Math.hypot((q.sx - p.sx) / (radio / 46 * 1), (q.sy - p.sy) / (radio / 46 * 1.2));
    el.classList.toggle('oculta', d > 26);
  });
}

// ---------- actuar ----------
// Lo que está al frente, a alcance. Devuelve la cosa más cercana en el cono de mirada.
function delanteDeMi() {
  let mejor = null;
  for (const o of objetosVisibles(j)) {
    if (o.x === undefined) continue;
    const dx = o.x - yo.x, dy = o.y - yo.y, d = Math.hypot(dx, dy);
    if (d > ALCANCE) continue;
    const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - yo.ang), Math.cos(Math.atan2(dy, dx) - yo.ang)));
    if (diff > CONO) continue;
    if (!mejor || d < mejor.d) mejor = { o, d };
  }
  return mejor?.o ?? null;
}

function enPuerta() {
  return yo.y < 34 && Math.abs(yo.x - 50) < 14 && yo.ang < -Math.PI / 4 && yo.ang > -3 * Math.PI / 4;
}

function actualizarPrompt() {
  const pr = $('#prompt');
  let texto = '';
  const o = delanteDeMi();
  if (enPuerta()) texto = 'Actuar: salir por la puerta';
  else if (o && OBJETOS[o.tipo].fija) texto = (j.mano || j.bolso.length) ? 'Actuar: combinar en la mesa' : 'La mesa de trabajo: necesitás cosas para combinar';
  else if (o) texto = `Actuar: tomar ${nombre(o.tipo)}`;
  pr.textContent = texto;
  pr.hidden = !texto;
}

function actuar() {
  if (inventarioAbierto) return;
  if (enPuerta()) return avisar(salir(j));
  const o = delanteDeMi();
  if (!o) return avisar({ ok: false, msg: 'No hay nada delante tuyo. Acercate y mirá hacia la cosa.' });
  if (OBJETOS[o.tipo].fija) {
    if (!(j.mano || j.bolso.length)) return avisar({ ok: false, msg: 'Necesitás cosas para combinar en la mesa.' });
    return abrirInventario(true, true);
  }
  avisar(tomar(j, o.uid));
}

// ---------- inventario (pantalla aparte) ----------
function abrirInventario(abrir, combinar_ = false) {
  inventarioAbierto = abrir;
  combinando = abrir && combinar_;
  sel = null;
  $('#inventario').hidden = !abrir;
  $('#escena').classList.toggle('tapada', abrir);
  if (!abrir) combinando = false;
  render();
}

function avisar(res) {
  if (res) $('#estado').textContent = res.msg;
  if (res?.ok) {
    if (combinando) combinando = false;
    if (sel !== null && !existe(sel)) sel = null;
  }
  guardarPartida();
  render();
}
function existe(uid) {
  return j.mano?.uid === uid || j.bolso.some((o) => o.uid === uid) || objetosVisibles(j).some((o) => o.uid === uid);
}

function tocarCasillero(uid) {
  if (combinando) {
    if (uid === sel) { combinando = false; sel = null; return render(); }
    if (sel === null) { sel = uid; return render(); }
    return avisar(combinar(j, sel, uid));
  }
  sel = sel === uid ? null : uid;
  render();
}

function objetoDe(uid) {
  return (j.mano?.uid === uid ? j.mano : null) ?? j.bolso.find((o) => o.uid === uid);
}

function renderInventario() {
  const celda = (o) => (o
    ? `<button class="casillero-obj ${o.uid === sel ? 'sel' : ''} ${combinando && o.uid !== sel ? 'comb' : ''}" data-uid="${o.uid}"><span class="ico">${ICONO[o.tipo] ?? '❔'}</span><span>${esc(nombre(o.tipo))}</span></button>`
    : '<span class="vacio-c"></span>');
  $('#mano').innerHTML = celda(j.mano);
  $('#bolso').innerHTML = Array.from({ length: CUPO_BOLSO }, (_, i) => celda(j.bolso[i])).join('');
  $('#cupo').textContent = `${j.bolso.length} de ${CUPO_BOLSO}`;
  const acc = [];
  if (combinando) {
    $('#inv-guia').textContent = sel === null ? 'Elegí la primera cosa para combinar.' : `Combinando ${nombre(objetoDe(sel).tipo)}: elegí la otra.`;
    acc.push('<button data-cancelar="1">Cancelar</button>');
  } else if (sel !== null) {
    const o = objetoDe(sel);
    $('#inv-guia').textContent = `Elegiste ${nombre(o.tipo)}.`;
    acc.push('<button data-acc="usar">Usar</button>', '<button data-acc="dejar">Dejar acá</button>', '<button data-acc="comb">Combinar con otra…</button>');
    if (j.mano?.uid === sel) acc.push('<button data-acc="guardar">Guardar en el bolso</button>');
  } else {
    $('#inv-guia').textContent = 'Tocá una cosa para elegirla.';
  }
  $('#inv-acciones').innerHTML = acc.join('');
}

// ---------- dibujo ----------
function render() {
  const def = cargarCuarto(j.cuartos[j.actual].src);
  const visibles = objetosVisibles(j);
  $('#cuarto-nombre').textContent = j.cuartos[j.actual].nombre;
  $('#puerta-txt').textContent = def.puerta.texto;
  const tienes = [j.mano, ...j.bolso].filter(Boolean).map((o) => o.tipo);
  $('#candado').textContent = tienes.includes(def.puerta.requiere) ? '🔓' : '🔒';
  $('#piezas').innerHTML = visibles.map((o) => {
    const p = proy(o.x, o.y);
    const fija = OBJETOS[o.tipo].fija;
    return `<div class="pieza ${fija ? 'mesa' : ''}" data-x="${o.x}" data-y="${o.y}" style="left:${p.sx}%;top:${p.sy}%;transform:translate(-50%,-100%) scale(${p.sc})">
      <span class="ico">${ICONO[o.tipo] ?? '❔'}</span><span class="txt">${esc(fija ? 'mesa de trabajo' : nombre(o.tipo))}</span></div>`;
  }).join('');
  $('#inventario').hidden = !inventarioAbierto;
  if (inventarioAbierto) renderInventario();
  $('#log').innerHTML = j.log.slice(0, 30).map((t) => `<li>${esc(t)}</li>`).join('') || '<li>Todavía nada.</li>';
  $('#codigo').textContent = j.cuartos[j.actual].src;
  pintarYo();
  pintarLuz();
}

// Toques en el inventario.
document.addEventListener('click', (e) => {
  if (!inventarioAbierto) return;
  const c = e.target.closest('.casillero-obj');
  if (c) return tocarCasillero(Number(c.dataset.uid));
  const b = e.target.closest('#inv-acciones button');
  if (!b) return;
  if (b.dataset.cancelar) { combinando = false; sel = null; return render(); }
  const a = b.dataset.acc;
  if (a === 'comb') { combinando = true; return render(); }
  if (a === 'usar') return avisar(usarObjeto(j, sel));
  if (a === 'guardar') return avisar(guardar(j));
  if (a === 'dejar') {
    const p = { x: yo.x + Math.cos(yo.ang) * 12, y: yo.y + Math.sin(yo.ang) * 12 };
    if (!libre(p.x, p.y)) return avisar({ ok: false, msg: 'No hay lugar delante tuyo para dejarla.' });
    return avisar(dejar(j, sel, p.x, p.y));
  }
});

iniciar();
