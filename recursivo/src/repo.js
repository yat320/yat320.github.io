// =====================================================================
// TIEMPO TIPO GIT
// Cada punto de control (commit) guarda: el código de la era, el
// world_dsl (reglas) y el mundo entero. Se puede volver atrás (irAPunto),
// abrir ramas (crearRama, irARama), traer una regla de otro punto
// (traerRegla, como cherry-pick) y sumar las reglas de otra rama (fusionar).
// =====================================================================

export function hash(texto) {
  let h = 0x811c9dc5;
  for (let k = 0; k < texto.length; k++) { h ^= texto.charCodeAt(k); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
}

export function crearRepo() {
  return { commits: {}, ramas: {}, head: { rama: 'main' }, actual: null };
}

// snap = { era, nombre, src, dsl, mundo, cambios }
export function commit(repo, snap, msg) {
  const padre = repo.actual;
  const id = hash(JSON.stringify([padre, snap.era, snap.src, snap.dsl, snap.mundo]));
  repo.commits[id] = { id, padre, msg, ...snap };
  repo.actual = id;
  if (repo.head.rama) repo.ramas[repo.head.rama] = id; // avanza la rama
  else repo.head = { commit: id };                     // punto suelto (sin rama)
  return id;
}

// checkout a un punto: queda "suelto", como en git.
export function irAPunto(repo, id) {
  const c = repo.commits[id];
  if (!c) throw new Error('No existe ese punto.');
  repo.actual = id;
  repo.head = { commit: id };
  return c;
}

export function irARama(repo, nombre) {
  const id = repo.ramas[nombre];
  if (!id) throw new Error(`No existe la rama ${nombre}.`);
  repo.actual = id;
  repo.head = { rama: nombre };
  return repo.commits[id];
}

// branch + switch: la rama nace en el punto actual y quedás en ella.
export function crearRama(repo, nombre) {
  if (!nombre) throw new Error('Ponele un nombre a la rama.');
  if (repo.ramas[nombre]) throw new Error(`Ya existe la rama ${nombre}.`);
  if (!repo.actual) throw new Error('Todavía no hay puntos.');
  repo.ramas[nombre] = repo.actual;
  repo.head = { rama: nombre };
}

// cherry-pick: copia una regla (activa o latente) de otro punto como latente
// acá, con peso alto, para que entre en la próxima era.
export function traerRegla(dsl, otro, id, origenId) {
  const fuente = otro.latentes.find((l) => l.id === id) || otro.activas.find((a) => a.id === id);
  if (!fuente) throw new Error('Esa regla no está en ese punto.');
  const nuevo = `${id}@${origenId}`;
  if (dsl.latentes.some((l) => l.id === nuevo)) throw new Error('Esa regla ya la trajiste.');
  dsl.latentes.push({
    id: nuevo, cond: { total: 0 }, plantilla: fuente.plantilla, params: fuente.params,
    peso: 4, profundidad: 0, origen: `traída de ${origenId}`, materializada: false,
  });
  return dsl;
}

// merge: suma las reglas latentes de otra rama que acá no existen.
export function fusionar(dsl, otro, rama) {
  let n = 0;
  for (const l of otro.latentes) {
    if (dsl.latentes.some((x) => x.id === l.id)) continue;
    dsl.latentes.push({ ...l, materializada: false, origen: `fusión de ${rama}` });
    n++;
  }
  return n;
}

// git log: del punto actual hacia atrás.
export function cadena(repo) {
  const out = [];
  let id = repo.actual;
  while (id && repo.commits[id]) { out.push(repo.commits[id]); id = repo.commits[id].padre; }
  return out;
}
