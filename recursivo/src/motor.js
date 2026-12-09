// =====================================================================
// MOTOR FIJO: no cambia entre eras.
// Guarda el mundo (grilla 16x16), lleva el reloj, aplica las acciones
// del jugador y ejecuta la regla de la era actual sobre cada celda.
// Lo que SÍ cambia de era (acciones, reglas, tarea, velocidad) viene del
// código generado, que este motor carga en caliente con cargarEra().
// =====================================================================

export const TAM = 16;
export const MAX_VIDA = 3;
export const NOMBRE_TIPO = { tierra: 'tierra', semilla: 'semilla', planta: 'planta', arbol: 'árbol', casa: 'casa' };

export function crearMundo(semilla = 1) {
  return {
    grid: Array.from({ length: TAM * TAM }, () => ({ tipo: 'tierra', vida: 0, edad: 0, mojada: 0 })),
    t: 0,            // ticks del reloj
    conteo: {},      // acciones de esta era, por id (para el resumen)
    acciones: 0,     // acciones de esta era (cuentan contra el cupo)
    rs: semilla | 0, // estado del azar: se guarda en cada punto de control
  };
}

// Azar reproducible (mulberry32). El estado vive en el mundo: volver a un
// punto de control y jugar igual da el mismo resultado.
export function azar(mundo) {
  mundo.rs = (mundo.rs + 0x6d2b79f5) | 0;
  let t = Math.imul(mundo.rs ^ (mundo.rs >>> 15), 1 | mundo.rs);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function cuenta(grid, tipo) {
  let n = 0;
  for (const c of grid) if (c.tipo === tipo) n++;
  return n;
}

// Los 4 vecinos de una celda (sin dar la vuelta por los bordes).
export function vecinos(i) {
  const x = i % TAM, y = Math.floor(i / TAM), out = [];
  if (x > 0) out.push(i - 1);
  if (x < TAM - 1) out.push(i + 1);
  if (y > 0) out.push(i - TAM);
  if (y < TAM - 1) out.push(i + TAM);
  return out;
}

// Una acción del jugador sobre una celda. Los datos de la acción vienen de la era.
export function aplicarAccion(mundo, i, acc) {
  const c = mundo.grid[i];
  if (!acc.desde.includes(c.tipo)) {
    return { ok: false, motivo: `${acc.nombre} no sirve sobre ${NOMBRE_TIPO[c.tipo]}.` };
  }
  if (acc.a && acc.a !== c.tipo) { c.tipo = acc.a; c.edad = 0; }
  if (acc.vida !== undefined) c.vida = acc.vida;
  if (acc.sumar_vida) c.vida = Math.min(MAX_VIDA, c.vida + acc.sumar_vida);
  if (acc.mojar) c.mojada = acc.mojar;
  if (c.tipo === 'tierra') { c.vida = 0; c.mojada = 0; }
  mundo.acciones++;
  mundo.conteo[acc.id] = (mundo.conteo[acc.id] || 0) + 1;
  return { ok: true };
}

// Un tick del reloj: envejece todo, seca el agua y corre las reglas de la era.
// Devuelve los eventos que avisaron las reglas (para mostrar causa y efecto).
export function tick(mundo, era) {
  mundo.t++;
  const eventos = [];
  for (const c of mundo.grid) {
    c.edad++;
    if (c.mojada > 0) c.mojada--;
  }
  const ctx = {
    t: mundo.t,
    rng: () => azar(mundo),
    vecinos: (j) => vecinos(j).map((k) => mundo.grid[k]),
    evento: (msg, regla) => eventos.push({ t: mundo.t, msg, regla }),
  };
  const antes = mundo.grid.map((c) => c.tipo);
  mundo.grid.forEach((c, i) => era.tick(c, i, ctx));
  // Celdas que cambió una regla en este tick (para iluminarlas en pantalla).
  eventos.celdas = antes.flatMap((t, i) => (mundo.grid[i].tipo !== t ? [i] : []));
  return eventos;
}

// Carga en caliente el código de una era (texto) y lo devuelve como objeto.
// Si no compila o le falta algo, tira error y el motor sigue con la anterior.
export function cargarEra(src) {
  const era = new Function('cuenta', src)(cuenta);
  if (!era || typeof era.tick !== 'function' || !Array.isArray(era.acciones) || !era.tarea) {
    throw new Error('la era no define acciones, tarea o tick');
  }
  return era;
}

export function tareaCumplida(mundo, era) {
  try { return era.tarea.comprobar(mundo.grid) === true; } catch { return false; }
}
