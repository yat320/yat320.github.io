// =====================================================================
// HABITACIÓN: núcleo del juego. Sin página: todo es lógica testeable.
//
// - Cada cuarto se genera POR CÓDIGO la primera vez que se entra, según lo
//   que el jugador hizo hasta ahí (historial). El código del cuarto queda
//   guardado como texto: volver al cuarto da el mismo cuarto.
// - Los objetos se toman, guardan, dejan, usan y combinan en la mesa.
// - Las reglas del cuarto (humedad, oscuridad) también salen del historial.
// =====================================================================

export const CUPO_BOLSO = 4;

// Objetos base: nombre a mostrar y peso (cuánto cuesta llevarlo en la mano).
export const OBJETOS = {
  mesa: { nombre: 'mesa de trabajo', fija: true },
  lampara: { nombre: 'lámpara', pesa: 1, fija: false },
  tabla: { nombre: 'tabla de madera', pesa: 2 },
  clavo: { nombre: 'clavo', pesa: 1 },
  alambre: { nombre: 'alambre', pesa: 1 },
  llave: { nombre: 'llave', pesa: 1 },
  cuerda: { nombre: 'cuerda', pesa: 1 },
  agua: { nombre: 'botella de agua', pesa: 1 },
  planta: { nombre: 'maceta', pesa: 2 },
  caja: { nombre: 'caja', pesa: 3, fija: false },
  // Productos (salen de la mesa):
  estante: { nombre: 'estante', pesa: 3 },
  ganzua: { nombre: 'ganzúa', pesa: 1 },
  gancho: { nombre: 'gancho', pesa: 1 },
  escalera: { nombre: 'escalera', pesa: 3 },
  soga: { nombre: 'soga', pesa: 1 },
  planta_regada: { nombre: 'maceta regada', pesa: 2 },
};

// Recetas de la mesa: dos cosas que entran, una que sale.
export const RECETAS = [
  { ing: ['tabla', 'clavo'], sale: 'estante' },
  { ing: ['llave', 'alambre'], sale: 'ganzua' },
  { ing: ['alambre', 'clavo'], sale: 'gancho' },
  { ing: ['tabla', 'tabla'], sale: 'escalera' },
  { ing: ['cuerda', 'gancho'], sale: 'soga' },
  { ing: ['agua', 'planta'], sale: 'planta_regada' },
];

// Nombres de cuartos según la forma en que se llega (cambia con el historial).
const NOMBRES = ['Cuarto', 'Taller', 'Depósito', 'Biblioteca', 'Sótano', 'Galería', 'Invernadero'];

// Generador reproducible (mulberry32).
function azar(estado) {
  estado.s = (estado.s + 0x6d2b79f5) | 0;
  let t = Math.imul(estado.s ^ (estado.s >>> 15), 1 | estado.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Historial: lo que el jugador hizo. Es lo que el generador lee para armar el cuarto que viene.
export function nuevoJuego(semilla = 1) {
  return {
    semilla,
    cuartos: {},   // id -> { src, nombre }   (código de cada cuarto, persistente)
    estado: {},    // id -> { objetos, abierta, lamparaEncendida }
    actual: 0,
    bolso: [],     // objetos guardados (hasta CUPO_BOLSO)
    mano: null,    // un objeto en la mano
    historial: { usos: {}, creados: {}, combinaciones: 0, cuartosVistos: 0 },
    siguienteUid: 1,
    log: [],
  };
}

// Carga el código de un cuarto (texto) y lo devuelve como objeto.
export function cargarCuarto(src) {
  const c = new Function(src)();
  if (!c || !Array.isArray(c.objetos) || !c.puerta || !Array.isArray(c.reglas)) {
    throw new Error('el cuarto no define objetos, puerta o reglas');
  }
  return c;
}

// Genera el código del cuarto n según el historial. Devuelve el texto.
// Sólo lee el historial y la semilla: mismas entradas, mismo cuarto.
export function generarCodigoCuarto(juego, n) {
  const h = juego.historial;
  const estado = { s: juego.semilla + n * 7919 };
  const r = () => azar(estado);

  // 1) La puerta pide un producto. Pesa más lo que ya hacés (lo "familiar"),
  //    con un toque de azar para que no sea siempre lo mismo.
  const pesos = RECETAS.map((rc) => 1 + (h.creados[rc.sale] || 0) * 2 + r());
  let suma = pesos.reduce((a, b) => a + b, 0), x = r() * suma, k = 0;
  while (k < RECETAS.length - 1 && x > pesos[k]) { x -= pesos[k]; k++; }
  const receta = RECETAS[k];
  const requiere = receta.sale;

  // 2) Objetos: los ingredientes de la receta siempre están (se puede resolver),
  //    más algunos al azar. Si ya hiciste mucho, aparece más de lo que usás.
  const tipos = [...receta.ing];
  const extras = Object.keys(OBJETOS).filter((t) => !OBJETOS[t].fija && !RECETAS.some((rc) => rc.sale === t) && !tipos.includes(t));
  const cuantos = 2 + (h.combinaciones > 3 ? 1 : 0);
  for (let i = 0; i < cuantos; i++) tipos.push(extras[Math.floor(r() * extras.length)]);
  // La mesa de trabajo siempre está: es lo que hace que el cuarto sea "de trabajo".
  const objetos = ['mesa', ...tipos].map((t) => ({ tipo: t }));

  // 3) Reglas del cuarto, según lo que usaste. Cada regla es código: se guarda en el texto.
  const reglas = [];
  // Humedad: el clavo se oxida. No se aplica si la puerta depende de un clavo (no quedaría solución).
  const dependeDeClavo = ['estante', 'gancho', 'soga'].includes(requiere);
  if ((h.usos.agua || 0) >= 2 && !dependeDeClavo) reglas.push('humedad');
  if ((h.usos.lampara || 0) === 0 && n > 0) {
    // Oscuridad: los objetos que no son ingredientes de la receta se ven sólo con la lámpara encendida.
    reglas.push('oscuridad');
    objetos.push({ tipo: 'lampara' });
    objetos.forEach((o) => { if (o.tipo !== 'mesa' && o.tipo !== 'lampara' && !receta.ing.includes(o.tipo)) o.oculto = true; });
  }

  const nombre = `${NOMBRES[Math.min(NOMBRES.length - 1, n)]} ${n + 1}`;
  return `// Cuarto ${n + 1} generado por código según lo que hiciste hasta entrar.
return {
  nombre: ${JSON.stringify(nombre)},
  objetos: ${JSON.stringify(objetos)},
  puerta: { requiere: ${JSON.stringify(requiere)}, texto: ${JSON.stringify(`La puerta está trabada. Necesitás ${OBJETOS[requiere].nombre}.`)} },
  reglas: ${JSON.stringify(reglas)},
};
`;
}

// Posiciones en el cuarto (en % del ancho y alto). La mesa va fija al centro-derecha;
// la lámpara en una esquina; el resto se reparte al azar sin encimarse.
export const MESA = { x: 66, y: 34 };
export const PUERTA = { x: 50, y: 0 };
export function ubicar(objetos, estado) {
  const r = () => azar(estado);
  // Cada cosa ocupa una caja (mitad de ancho y alto, en %). Entre dos cajas tiene que
  // quedar lugar para que pase el personaje (7% de ancho, 8% de alto) sin quedar trabado.
  const cajas = [{ x: MESA.x, y: MESA.y, hw: 17, hh: 11 }];
  const pasa = (q, c) => Math.abs(q.x - c.x) > q.hw + 10 + 8 || Math.abs(q.y - c.y) > q.hh + 11 + 9;
  return objetos.map((o) => {
    if (o.tipo === 'mesa') return { ...o, x: MESA.x, y: MESA.y };
    if (o.tipo === 'lampara') return { ...o, x: 16, y: 14 };
    let pos = null;
    for (let k = 0; k < 80 && !pos; k++) {
      const c = { x: 16 + r() * 68, y: 40 + r() * 46 };
      if (cajas.every((q) => pasa(q, c))) pos = c;
    }
    pos = pos ?? { x: 16 + r() * 68, y: 40 + r() * 46 };
    cajas.push({ x: pos.x, y: pos.y, hw: 10, hh: 11 });
    return { ...o, x: Math.round(pos.x), y: Math.round(pos.y) };
  });
}

// Mueve un objeto que está en el cuarto a otra posición (en %).
export function moverEnCuarto(juego, uid, x, y) {
  const o = juego.estado[juego.actual].objetos.find((q) => q.uid === uid);
  if (!o) return no('Eso no está en el cuarto.');
  o.x = Math.max(2, Math.min(94, Math.round(x)));
  o.y = Math.max(4, Math.min(92, Math.round(y)));
  return { ok: true, msg: '' };
}

// Entra a un cuarto. Si no existe todavía, lo genera y guarda su código.
export function entrarCuarto(juego, n) {
  if (!juego.cuartos[n]) {
    const src = generarCodigoCuarto(juego, n);
    const def = cargarCuarto(src); // si no compila, tira error y no entra
    juego.cuartos[n] = { src, nombre: def.nombre };
    juego.estado[n] = {
      objetos: ubicar(def.objetos, { s: juego.semilla + n * 104729 }).map((o) => ({ uid: juego.siguienteUid++, tipo: o.tipo, oculto: !!o.oculto, x: o.x, y: o.y })),
      abierta: false,
      lamparaEncendida: false,
    };
    juego.historial.cuartosVistos++;
  }
  juego.actual = n;
  return juego.cuartos[n];
}

// Los objetos del cuarto actual, tal como se ven (oscuridad: los ocultos no aparecen si la lámpara está apagada).
export function objetosVisibles(juego) {
  const est = juego.estado[juego.actual];
  const def = cargarCuarto(juego.cuartos[juego.actual].src);
  const oscuro = def.reglas.includes('oscuridad') && !est.lamparaEncendida;
  return est.objetos.filter((o) => !(oscuro && o.oculto));
}

function buscar(juego, uid) {
  if (juego.mano && juego.mano.uid === uid) return { donde: 'mano', obj: juego.mano };
  const b = juego.bolso.find((o) => o.uid === uid);
  if (b) return { donde: 'bolso', obj: b };
  const r = juego.estado[juego.actual].objetos.find((o) => o.uid === uid);
  if (r) return { donde: 'cuarto', obj: r };
  return null;
}

const anotar = (juego, texto) => { juego.log.unshift(texto); if (juego.log.length > 60) juego.log.length = 60; return { ok: true, msg: texto }; };
const no = (texto) => ({ ok: false, msg: texto });
const usar = (juego, verbo) => { juego.historial.usos[verbo] = (juego.historial.usos[verbo] || 0) + 1; };

// Toma un objeto del cuarto con la mano.
export function tomar(juego, uid) {
  const f = buscar(juego, uid);
  if (!f || f.donde !== 'cuarto') return no('Eso no está en el cuarto.');
  if (OBJETOS[f.obj.tipo].fija) return no(`La ${OBJETOS[f.obj.tipo].nombre} no se mueve.`);
  if (juego.mano) return no('Ya tenés algo en la mano: guardalo o dejalo.');
  juego.estado[juego.actual].objetos = juego.estado[juego.actual].objetos.filter((o) => o.uid !== uid);
  juego.mano = f.obj;
  return anotar(juego, `Agarraste ${OBJETOS[f.obj.tipo].nombre}.`);
}

// Pasa lo que está en la mano al bolso (cupo limitado).
export function guardar(juego) {
  if (!juego.mano) return no('No tenés nada en la mano.');
  if (juego.bolso.length >= CUPO_BOLSO) return no(`El bolso está lleno (${CUPO_BOLSO}). Dejá algo primero.`);
  juego.bolso.push(juego.mano);
  const t = OBJETOS[juego.mano.tipo].nombre;
  juego.mano = null;
  return anotar(juego, `Guardaste ${t} en el bolso.`);
}

// Deja un objeto (de la mano o del bolso) en el cuarto.
export function dejar(juego, uid, x = 50, y = 60) {
  const f = buscar(juego, uid);
  if (!f || f.donde === 'cuarto') return no('No tenés eso.');
  if (f.donde === 'mano') juego.mano = null; else juego.bolso = juego.bolso.filter((o) => o.uid !== uid);
  juego.estado[juego.actual].objetos.push({ ...f.obj, x: Math.round(x), y: Math.round(y) });
  return anotar(juego, `Dejaste ${OBJETOS[f.obj.tipo].nombre} en el cuarto.`);
}

// Combina dos objetos que tenés (mano o bolso) sobre la mesa del cuarto.
export function combinar(juego, uidA, uidB) {
  const hayMesa = juego.estado[juego.actual].objetos.some((o) => o.tipo === 'mesa');
  if (!hayMesa) return no('Necesitás una mesa de trabajo en este cuarto.');
  const a = buscar(juego, uidA), b = buscar(juego, uidB);
  if (!a || !b || a.obj.uid === b.obj.uid) return no('Elegí dos cosas distintas.');
  if (OBJETOS[a.obj.tipo].fija || OBJETOS[b.obj.tipo].fija) return no('La mesa no se combina.');
  const tipos = [a.obj.tipo, b.obj.tipo];
  const def = cargarCuarto(juego.cuartos[juego.actual].src);
  if (def.reglas.includes('humedad') && tipos.includes('clavo')) {
    return no('El clavo se oxidó con la humedad del cuarto. No sirve para combinar.');
  }
  const rc = RECETAS.find((r) => r.ing.length === 2 && [...r.ing].sort().join() === [...tipos].sort().join());
  if (!rc) return no(`${OBJETOS[tipos[0]].nombre} y ${OBJETOS[tipos[1]].nombre} no hacen nada juntos.`);
  // Consumo los ingredientes. El producto va a la mano; si está ocupada, al bolso; si no entra, queda en el cuarto, sobre la mesa.
  for (const f of [a, b]) {
    if (f.donde === 'mano') juego.mano = null;
    else if (f.donde === 'bolso') juego.bolso = juego.bolso.filter((o) => o.uid !== f.obj.uid);
    else juego.estado[juego.actual].objetos = juego.estado[juego.actual].objetos.filter((o) => o.uid !== f.obj.uid);
  }
  const nuevo = { uid: juego.siguienteUid++, tipo: rc.sale };
  if (!juego.mano) juego.mano = nuevo;
  else if (juego.bolso.length < CUPO_BOLSO) juego.bolso.push(nuevo);
  else juego.estado[juego.actual].objetos.push({ ...nuevo, x: MESA.x - 6, y: MESA.y + 14 });
  usar(juego, 'combinar'); juego.historial.combinaciones++;
  juego.historial.creados[rc.sale] = (juego.historial.creados[rc.sale] || 0) + 1;
  return anotar(juego, `En la mesa hiciste ${OBJETOS[rc.sale].nombre}.`);
}

// Usa un objeto. La lámpara se enciende/apaga; el agua moja la maceta.
export function usarObjeto(juego, uid) {
  const f = buscar(juego, uid);
  if (!f || f.donde === 'cuarto') return no('Tenés que tenerlo en la mano o en el bolso.');
  const t = f.obj.tipo;
  usar(juego, t);
  if (t === 'lampara') {
    const est = juego.estado[juego.actual];
    est.lamparaEncendida = !est.lamparaEncendida;
    return anotar(juego, est.lamparaEncendida ? 'Encendiste la lámpara: se ven más cosas.' : 'Apagaste la lámpara.');
  }
  return anotar(juego, `Usaste ${OBJETOS[t].nombre}. No pasó nada.`);
}

// Intenta salir por la puerta con un objeto que la abre.
export function salir(juego) {
  const def = cargarCuarto(juego.cuartos[juego.actual].src);
  const llave = [juego.mano, ...juego.bolso].filter(Boolean).find((o) => o.tipo === def.puerta.requiere);
  if (!llave) return no(def.puerta.texto);
  usar(juego, 'salir');
  const siguiente = juego.actual + 1;
  entrarCuarto(juego, siguiente);
  return anotar(juego, `Abriste la puerta con ${OBJETOS[llave.tipo].nombre} y entraste a ${juego.cuartos[siguiente].nombre}.`);
}
