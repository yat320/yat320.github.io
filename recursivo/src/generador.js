// =====================================================================
// GENERADOR: arma el código de la era siguiente.
// Entra: world_dsl (reglas latentes, activas, tendencias) + el resumen de
// lo que hizo el jugador en la era que terminó.
// Sale: un world_dsl nuevo + el código fuente de la era nueva (texto JS).
//
// Lo recursivo: cada regla que se materializa deja latentes a sus "hijas",
// que solo pueden aparecer después de ella. Cada bloque de acciones decide
// qué regla entra, y esa regla decide qué puede venir después.
// =====================================================================
import { cargarEra, crearMundo, tick, azar } from './motor.js';

export const CUPO_BASE = 10;

// Acciones base. Cada era las copia y puede mejorarlas (ver BONOS).
export const ACCIONES = {
  sembrar: { id: 'sembrar', nombre: 'Sembrar', desde: ['tierra'], a: 'semilla', vida: 2 },
  regar: { id: 'regar', nombre: 'Regar', desde: ['semilla', 'planta'], a: null, mojar: 2, sumar_vida: 1 },
  talar: { id: 'talar', nombre: 'Talar', desde: ['arbol', 'planta'], a: 'tierra' },
  plantar_arbol: { id: 'plantar_arbol', nombre: 'Plantar árbol', desde: ['tierra', 'semilla'], a: 'arbol', vida: 3 },
  construir: { id: 'construir', nombre: 'Construir casa', desde: ['tierra'], a: 'casa' },
};

// Adaptación: la acción que más usaste (6 veces o más en total) mejora.
const BONOS = {
  sembrar: { acc: { vida: 3 }, texto: 'sembrar ahora da 3 de vida' },
  regar: { acc: { sumar_vida: 2 }, texto: 'regar ahora da 2 de vida' },
  talar: { cupo: 2, texto: 'el cupo de acciones sube 2' },
};

const entre = (r, a, b) => a + Math.floor(r() * (b - a + 1));

// AFUERA: cada puerta es un cambio de era. El lugar que viene depende de lo
// que más hiciste (si construiste, una calle; si sembraste, un patio…).
export const LUGARES = ['Patio', 'Calle', 'Plaza', 'Bosque', 'Barrio', 'Río', 'Pueblo'];
const LUGAR_POR_ACCION = {
  sembrar: ['Patio', 'Huerta'], regar: ['Río', 'Jardín'], talar: ['Bosque', 'Claro'],
  plantar_arbol: ['Parque', 'Bosque'], construir: ['Calle', 'Barrio', 'Pueblo'],
};
export const DIRECCIONES = ['norte', 'sur', 'este', 'oeste'];
const OPUESTA = { norte: 'sur', sur: 'norte', este: 'oeste', oeste: 'este' };

// Elige el lugar de la era nueva y la puerta por la que se sale del actual.
// Nunca repite el lugar anterior. Devuelve { lugar, salida, entrada }.
export function elegirLugar(dsl, dom, rnd) {
  const pref = (dom && LUGAR_POR_ACCION[dom]) || LUGARES;
  let opciones = pref.filter((l) => l !== dsl.lugar);
  if (!opciones.length) opciones = LUGARES.filter((l) => l !== dsl.lugar);
  const lugar = opciones[Math.floor(rnd() * opciones.length)];
  const salida = DIRECCIONES[Math.floor(rnd() * DIRECCIONES.length)];
  return { lugar, salida, entrada: OPUESTA[salida] };
}

// Biblioteca de reglas. Cada una sabe escribir su propio código de tick.
// En ese código: c = celda, i = índice, ctx = { t, rng, vecinos(i), evento(msg, regla) }.
export const PLANTILLAS = {
  crecer: {
    titulo: 'Crecen las plantas', hijos: [],
    defecto: () => ({ T: 3 }),
    texto: (p) => `las semillas se vuelven plantas a los ${p.T} ticks`,
    codigo: (p) => `if (c.tipo === 'semilla' && c.edad >= ${p.T}) { c.tipo = 'planta'; c.vida = 2; c.edad = 0; }`,
  },
  sequia: {
    titulo: 'Sequía', hijos: ['incendio'],
    defecto: (r) => ({ P: entre(r, 4, 7) }),
    texto: (p) => `cada ${p.P} ticks se seca el agua del terreno`,
    codigo: (p) => `if (ctx.t % ${p.P} === 0) { c.mojada = 0; if (i === 0) ctx.evento('Sequía: se secó el agua del terreno', 'sequía'); }`,
  },
  lluvia: {
    titulo: 'Lluvia', hijos: ['propagar'],
    defecto: (r) => ({ P: entre(r, 4, 6) }),
    texto: (p) => `cada ${p.P} ticks llueve y todo se moja`,
    codigo: (p) => `if (ctx.t % ${p.P} === 0 && c.tipo !== 'casa') { c.mojada = 2; if (i === 0) ctx.evento('Llovió: todo el terreno se mojó', 'lluvia'); }`,
  },
  marchitar: {
    titulo: 'Falta de agua', hijos: ['lluvia'],
    defecto: (r) => ({ T: entre(r, 2, 4) }),
    texto: (p) => `las plantas sin agua pierden vida cada ${p.T} ticks`,
    codigo: (p) => `if ((c.tipo === 'planta' || c.tipo === 'semilla') && c.mojada === 0 && c.edad > 0 && c.edad % ${p.T} === 0) { c.vida -= 1; if (c.vida <= 0) { c.tipo = 'tierra'; c.vida = 0; ctx.evento('Se murió una planta sin agua', 'falta de agua'); } }`,
  },
  propagar: {
    titulo: 'El bosque se expande', hijos: ['sequia'],
    defecto: () => ({}),
    texto: () => 'los árboles tiran semillas a la tierra de al lado',
    codigo: () => `if (c.tipo === 'tierra' && ctx.vecinos(i).some((v) => v.tipo === 'arbol') && ctx.rng() < 0.12) { c.tipo = 'semilla'; c.vida = 2; c.edad = 0; }`,
  },
  incendio: {
    titulo: 'Incendio', hijos: [],
    defecto: (r) => ({ P: entre(r, 3, 5) }),
    texto: (p) => `cada ${p.P} ticks, un árbol seco puede prenderse fuego`,
    codigo: (p) => `if (ctx.t % ${p.P} === 0 && c.tipo === 'arbol' && c.mojada === 0 && ctx.rng() < 0.3) { c.tipo = 'tierra'; c.vida = 0; ctx.evento('Incendio: se quemó un árbol', 'incendio'); }`,
  },
  ciudad: {
    titulo: 'Pueblo', hijos: [],
    defecto: () => ({}),
    texto: () => 'las semillas al lado de una casa crecen al toque',
    codigo: () => `if (c.tipo === 'semilla' && c.edad >= 1 && ctx.vecinos(i).some((v) => v.tipo === 'casa')) { c.tipo = 'planta'; c.vida = 2; c.edad = 0; }`,
  },
  acelerar: {
    titulo: 'El tiempo se acelera', hijos: [],
    defecto: () => ({}),
    texto: () => 'el reloj corre un tick más por segundo',
    codigo: null, // no toca celdas: cambia la velocidad de la era
  },
  // Regla inventada por una IA: título, texto y código vienen en params.
  ia: {
    titulo: 'Regla de la IA', hijos: [],
    defecto: () => ({ titulo: 'Regla de la IA', texto: 'una regla sin código', codigo: '' }),
    texto: (p) => p.texto,
    codigo: (p) => p.codigo || null,
  },
};

// ---------------------------------------------------------------------
// IA: el prompt que se le manda y el control del código que devuelve.
// ---------------------------------------------------------------------

// Lo que no puede aparecer en el código de la IA: bucles, acceso a la
// página, red, tiempo o construcción de código nuevo.
const PROHIBIDO = /\b(while|for|function|class|import|export|eval|Function|fetch|XMLHttpRequest|window|document|globalThis|self|localStorage|setTimeout|setInterval|constructor|prototype|__proto__|await|async|new|this)\b/;

export function validarCodigoIA(cod) {
  if (typeof cod !== 'string' || !cod.trim()) throw new Error('vino sin código');
  if (cod.length > 900) throw new Error('el código es demasiado largo');
  const m = cod.match(PROHIBIDO);
  if (m) throw new Error(`usa "${m[0]}", que no está permitido`);
  new Function('c', 'i', 'ctx', cod); // si no compila, tira SyntaxError
}

export function promptIA(dsl, resumen) {
  const reglas = dsl.activas.map((a) => `- ${PLANTILLAS[a.plantilla].texto(a.params)}`).join('\n');
  const usadas = Object.entries(resumen.acciones).map(([k, v]) => `${k}: ${v}`).join(', ') || 'ninguna';
  return `Sos el generador de reglas de un juego de simulación en una grilla de 16x16. Cada era suma UNA regla nueva que reacciona a lo que hizo el jugador. Inventá la regla de la era ${dsl.era + 1}.

LO QUE HIZO EL JUGADOR
- Acciones en la era que terminó: ${usadas}
- Acciones acumuladas en todas las eras: ${JSON.stringify(dsl.tendencias)}
- Tablero ahora (celdas por tipo): ${JSON.stringify(resumen.tablero)}

REGLAS QUE YA ESTÁN (no las repitas)
${reglas}

CÓMO ES EL MUNDO
- Cada celda c tiene: c.tipo ('tierra' | 'semilla' | 'planta' | 'arbol' | 'casa'), c.vida (0 a 3), c.edad (ticks desde que cambió de tipo), c.mojada (ticks de agua que le quedan, 0 = seca).
- El jugador puede: sembrar (tierra a semilla), regar (moja semilla o planta y suma vida), talar (árbol o planta a tierra), plantar árbol, construir casa (sobre tierra).
- Tu código corre en cada tick, una vez por celda, con estas variables: c (la celda), i (su índice, 0 a 255; i === 0 es la primera celda), ctx.t (número de tick), ctx.rng() (azar entre 0 y 1), ctx.vecinos(i) (lista de las hasta 4 celdas vecinas, se pueden leer y modificar), ctx.evento(mensaje, etiqueta) (avisa al jugador qué pasó; usalo con moderación: cuando ocurre algo raro, o con i === 0 para eventos generales).
- Si cambiás c.tipo, poné c.edad = 0. Si una celda pasa a 'tierra', poné c.vida = 0.

LO QUE TIENE QUE TENER LA REGLA
- Que responda a un patrón del jugador (lo que más hizo, o lo que nunca hizo) y que se note en el tablero en pocos ticks, sin borrar todo.
- Código JavaScript corto: 1 a 4 sentencias, solo if, asignaciones, operadores y .some/.filter/.length sobre ctx.vecinos(i). Sin bucles (for, while), sin funciones nuevas, sin new, sin acceso a window ni document. Máximo 600 caracteres.
- Textos en español rioplatense, cortos y claros.

Respondé solo con este JSON:
{"titulo": "2 a 4 palabras", "texto": "qué hace la regla, en una frase que entienda un jugador", "por_que": "qué hizo el jugador que la provocó, en una frase", "codigo": "el JavaScript", "hija": {"titulo": "...", "texto": "...", "codigo": "..."}}

"hija" es una regla que podría venir DESPUÉS de esta como consecuencia (mismas reglas de código). Si no se te ocurre una buena, poné "hija": null.`;
}

// El world_dsl del arranque: lo que todavía no pasó y espera un patrón tuyo.
export function dslInicial() {
  const l = (id, cond, plantilla, peso) => ({ id, cond, plantilla, peso, profundidad: 0, origen: 'semilla', materializada: false });
  return {
    version: 2,
    era: 1,
    lugar: 'Habitación',                       // dónde estás ahora
    recorrido: ['Habitación'],                 // por dónde pasaste, en orden
    puerta: null,                              // por qué puerta entraste

    semilla: 20261119,
    velocidad: 1,
    dominante: null,
    tendencias: { total: 0, sembrar: 0, regar: 0, talar: 0, plantar_arbol: 0, construir: 0 },
    activas: [{ id: 'crecer', plantilla: 'crecer', params: { T: 3 } }],
    latentes: [
      l('regar_mucho', { accion: 'regar', min: 4 }, 'sequia', 3),
      l('sembrar_mucho', { accion: 'sembrar', min: 3 }, 'marchitar', 3),
      l('talar_mucho', { accion: 'talar', min: 3 }, 'lluvia', 2),
      l('bosque', { accion: 'plantar_arbol', min: 2 }, 'propagar', 2),
      l('pueblo', { accion: 'construir', min: 2 }, 'ciudad', 2),
      l('prisa', { total: 12 }, 'acelerar', 1),
    ],
  };
}

export function cumple(cond, dsl) {
  if (cond.total !== undefined) return dsl.tendencias.total >= cond.total;
  if (cond.accion) return (dsl.tendencias[cond.accion] || 0) >= (cond.min ?? 1);
  if (cond.materializada) return dsl.activas.some((a) => a.id === cond.materializada);
  return false;
}

export function describir(cond) {
  if (cond.total !== undefined) return `hiciste ${cond.total} acciones en total`;
  if (cond.accion) return `usaste ${ACCIONES[cond.accion].nombre.toLowerCase()} ${cond.min} veces o más`;
  if (cond.materializada) return `ya está la regla "${cond.materializada}"`;
  return 'no hay patrón';
}

export function reglasDe(dsl) {
  return dsl.activas
    .map((a) => ({ id: a.id, cod: PLANTILLAS[a.plantilla].codigo?.(a.params) }))
    .filter((r) => r.cod);
}

export function resumirEra(mundo) {
  const tablero = {};
  for (const c of mundo.grid) tablero[c.tipo] = (tablero[c.tipo] || 0) + 1;
  return { acciones: { ...mundo.conteo }, total: mundo.acciones, tablero, ticks: mundo.t };
}

// Escribe el código fuente de una era. Es texto: se guarda en cada punto de
// control, se ve en la pestaña Código y se puede exportar como era_N.js.
export function fuenteEra({ nombre, lugar, cupo, velocidad, acciones, tarea, reglas }) {
  const cuerpo = reglas.length
    ? reglas.map((r) => `    // regla: ${r.id}\n    ${r.cod}`).join('\n')
    : '    // sin reglas: el mundo está quieto';
  return `// Era generada por generador.js. El motor la carga en caliente al cambiar de era.
// Lo que diga acá se ejecuta: si no compila, el motor no la carga.
return {
  nombre: ${JSON.stringify(nombre)},
  lugar: ${JSON.stringify(lugar || 'Habitación')},
  cupo: ${cupo},
  velocidad: ${velocidad},
  acciones: ${JSON.stringify(acciones, null, 2).replace(/\n/g, '\n  ')},
  tarea: {
    texto: ${JSON.stringify(tarea.texto)},
    tipo: ${JSON.stringify(tarea.tipo)},
    n: ${tarea.n},
    comprobar: (g) => cuenta(g, ${JSON.stringify(tarea.tipo)}) >= ${tarea.n},
  },
  // Reglas del mundo: corren en cada tick sobre cada celda.
  tick(c, i, ctx) {
${cuerpo}
  },
};
`;
}

// Compila la era y la hace correr unos ticks sobre un tablero de prueba.
// Si algo falla, tira error: una era rota no entra al juego.
function probar(src) {
  const era = cargarEra(src);
  const m = crearMundo(7);
  [[0, 'semilla'], [1, 'arbol'], [2, 'casa'], [3, 'planta'], [16, 'semilla']].forEach(([i, t]) => (m.grid[i].tipo = t));
  for (let k = 0; k < 8; k++) tick(m, era);
  return era;
}

export function eraBase() {
  const dsl = dslInicial();
  const acciones = ['sembrar', 'regar', 'talar', 'plantar_arbol'].map((id) => ACCIONES[id]);
  const tarea = { tipo: 'planta', n: 3, texto: 'Tené 3 plantas a la vez' };
  const nombre = 'Era 1: el terreno';
  const lugar = 'Habitación';
  const src = fuenteEra({ nombre, lugar, cupo: CUPO_BASE, velocidad: 1, acciones, tarea, reglas: reglasDe(dsl) });
  probar(src);
  return { dsl, src, nombre, lugar, cupo: CUPO_BASE, velocidad: 1, tarea, acciones, cambios: ['Arranque: estás en una habitación con un terreno vacío. Sembrá, regá y esperá a que crezca. Cuando termines, se abre una puerta.'] };
}

// El paso recursivo: world_dsl + resumen de la era -> world_dsl nuevo + código nuevo.
// propuesta (opcional): la regla que inventó la IA, {titulo, texto, por_que, codigo, hija}.
// Si viene, reemplaza a la elección de la biblioteca. Si su código no pasa
// la prueba, esta función tira error y quien llama genera sin IA.
export function siguienteEra(dsl0, resumen, cupoAnterior, propuesta = null) {
  const dsl = structuredClone(dsl0);
  const g = crearMundo(dsl.semilla + dsl.era * 7919); // azar propio de esta generación
  const rnd = () => azar(g);

  // 1) Tendencias: se acumula lo que hiciste en todas las eras.
  const tend = dsl.tendencias;
  for (const id of Object.keys(ACCIONES)) tend[id] = (tend[id] || 0) + (resumen.acciones[id] || 0);
  tend.total += resumen.total;

  // 2) Elegir: la regla latente con más peso cuyo patrón ya se dio.
  let porAzar = false;
  let elegida = null;
  if (propuesta) {
    validarCodigoIA(propuesta.codigo);
    const p = { titulo: String(propuesta.titulo || 'Regla de la IA').slice(0, 40), texto: String(propuesta.texto || 'regla nueva').slice(0, 160), codigo: propuesta.codigo };
    elegida = { id: `ia_${dsl.era + 1}`, cond: { total: 0 }, plantilla: 'ia', params: p, peso: 5, profundidad: 0, origen: 'IA', materializada: false };
    dsl.latentes.push(elegida);
  }
  if (!elegida) {
    elegida = dsl.latentes
      .filter((l) => !l.materializada && cumple(l.cond, dsl))
      .sort((a, b) => b.peso - a.peso || (a.id < b.id ? -1 : 1))[0];
  }
  if (!elegida) { porAzar = true; elegida = dsl.latentes.find((l) => !l.materializada); }
  if (!elegida) { // no queda nada latente: el generador inventa una regla
    const ks = Object.keys(PLANTILLAS).filter((k) => PLANTILLAS[k].codigo);
    elegida = { id: `azar_${dsl.era + 1}`, cond: { total: 0 }, plantilla: ks[Math.floor(rnd() * ks.length)], peso: 1, profundidad: 0, origen: 'azar', materializada: false };
    dsl.latentes.push(elegida);
  }

  // 3) Materializar: la regla pasa al código y deja latentes a sus hijas.
  const tpl = PLANTILLAS[elegida.plantilla];
  const params = elegida.params ?? tpl.defecto(rnd);
  elegida.materializada = true;
  dsl.activas.push({ id: elegida.id, plantilla: elegida.plantilla, params });
  const hijas = [];
  if (elegida.profundidad < 3) {
    for (const h of tpl.hijos) {
      const id = `${h}_de_${elegida.id}`;
      if (dsl.latentes.some((l) => l.id === id)) continue;
      const hija = { id, cond: { materializada: elegida.id }, plantilla: h, peso: 2, profundidad: elegida.profundidad + 1, origen: `hija de ${elegida.id}`, materializada: false };
      dsl.latentes.push(hija);
      hijas.push(hija);
    }
    // La IA también puede dejar una hija: queda latente hasta la era siguiente.
    const h = propuesta?.hija;
    if (elegida.plantilla === 'ia' && h && typeof h.codigo === 'string') {
      try {
        validarCodigoIA(h.codigo);
        const hija = {
          id: `${elegida.id}_hija`, cond: { materializada: elegida.id }, plantilla: 'ia',
          params: { titulo: String(h.titulo || 'Consecuencia').slice(0, 40), texto: String(h.texto || 'consecuencia').slice(0, 160), codigo: h.codigo },
          peso: 3, profundidad: 1, origen: `hija de ${elegida.id}`, materializada: false,
        };
        dsl.latentes.push(hija);
        hijas.push(hija);
      } catch { /* una hija con código inválido simplemente no entra */ }
    }
  }

  // 4) Adaptar: tiempo, cupo, acciones y tarea.
  dsl.era += 1;
  const vAntes = dsl.velocidad;
  if (elegida.plantilla === 'acelerar') dsl.velocidad = Math.min(3, dsl.velocidad + 1);
  const umbral = dsl.velocidad === 1 ? 20 : dsl.velocidad === 2 ? 40 : Infinity;
  if (tend.total >= umbral) dsl.velocidad = Math.min(3, dsl.velocidad + 1);

  const domPrev = dsl.dominante;
  const dom = Object.keys(BONOS).filter((a) => tend[a] >= 6).sort((a, b) => tend[b] - tend[a])[0] ?? null;
  dsl.dominante = dom;
  const bono = dom ? BONOS[dom] : {};
  const cupo = Math.min(24, CUPO_BASE + 2 * (dsl.era - 1) + (bono.cupo || 0));
  const acciones = Object.values(ACCIONES)
    .filter((a) => a.id !== 'construir' || dsl.era >= 2)
    .map((a) => ({ ...a, ...(a.id === dom ? bono.acc : {}) }));

  const k = 2 + dsl.era;
  const opciones = [
    { tipo: 'planta', n: k, texto: `Tené ${k} plantas a la vez` },
    { tipo: 'arbol', n: Math.ceil(k / 2), texto: `Tené ${Math.ceil(k / 2)} árboles a la vez` },
    { tipo: 'casa', n: 2 + Math.floor(dsl.era / 3), texto: `Construí ${2 + Math.floor(dsl.era / 3)} casas` },
  ];
  const tarea = opciones[Math.floor(rnd() * opciones.length)];

  // 5) Escribir el código y probarlo antes de aceptarlo.
  const titulo = elegida.plantilla === 'ia' ? params.titulo : tpl.titulo;
  const nombre = `Era ${dsl.era}: ${porAzar ? 'algo cambia' : titulo.toLowerCase()}`;
  // Afuera: la puerta lleva a otro lugar, según lo que más hiciste.
  // El lugar mira la acción más usada entre TODAS (no solo las que tienen bono).
  const domLugar = Object.keys(ACCIONES).filter((a) => tend[a] >= 4).sort((a, b) => tend[b] - tend[a])[0] ?? null;
  const { lugar, salida, entrada } = elegirLugar(dsl, domLugar, rnd);
  dsl.lugar = lugar;
  dsl.puerta = { salida, entrada };
  dsl.recorrido.push(lugar);
  const src = fuenteEra({ nombre, lugar, cupo, velocidad: dsl.velocidad, acciones, tarea, reglas: reglasDe(dsl) });
  probar(src);

  // 6) Contar qué cambió y por qué (esto es lo que ve el jugador).
  const porque = elegida.origen === 'IA'
    ? `La inventó la IA${propuesta.por_que ? `: ${String(propuesta.por_que).slice(0, 200)}` : ''}`
    : elegida.plantilla === 'ia' ? `Venía de antes (${elegida.origen})` : `Porque ${describir(elegida.cond)}`;
  const cambios = [
    porAzar
      ? `Regla nueva, sin un patrón tuyo claro: ${tpl.texto(params)}.`
      : `Regla nueva: ${tpl.texto(params)}. ${porque}.`,
  ];
  // La puerta va segunda: dice dónde estás ahora y de dónde venís.
  cambios.splice(1, 0, `Cruzaste la puerta del ${salida} y entraste a ${lugar.toLowerCase()}. La puerta de vuelta queda al ${entrada}.`);
  for (const h of hijas) {
    const t = h.plantilla === 'ia' ? h.params.titulo : PLANTILLAS[h.plantilla].titulo;
    cambios.push(`Queda esperando, para después: ${t.toLowerCase()} (nace de esta regla).`);
  }
  if (dsl.velocidad !== vAntes) cambios.push(`Tiempo: de ${vAntes} a ${dsl.velocidad} ticks por segundo.`);
  if (cupo !== cupoAnterior) cambios.push(`Cupo: de ${cupoAnterior} a ${cupo} acciones.`);
  if (dom && dom !== domPrev) cambios.push(`${ACCIONES[dom].nombre} es lo que más usás: ${bono.texto}.`);
  if (dsl.era === 2) cambios.push('Acción nueva: construir casa.');
  cambios.push(`Tarea nueva: ${tarea.texto}.`);

  return { dsl, src, nombre, lugar, cupo, velocidad: dsl.velocidad, tarea, acciones, cambios };
}
