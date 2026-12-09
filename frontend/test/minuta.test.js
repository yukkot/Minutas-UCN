// Pruebas de la lógica de la minuta: buscador, evaluación por opción y completado automático.
// Correr con: npm test (dentro de frontend)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscarRecetas } from '../src/busqueda.js';
import { clave, evaluar } from '../src/evaluacion.js';
import { completar } from '../src/generador.js';

// --- datos de ejemplo ---
const categorias = [
  { id: 1, nombre: 'Leguminosas', componentes: ['entrada', 'principal', 'acompanamiento'] },
  { id: 2, nombre: 'Carne de ave', componentes: ['principal'] },
  { id: 3, nombre: 'Pescado', componentes: ['principal'] },
  { id: 4, nombre: 'Tomate', componentes: ['entrada'] },
  { id: 5, nombre: 'Verduras', componentes: ['entrada'] },
  { id: 6, nombre: 'Fruta natural', componentes: ['postre'] },
];
// 96 recetas: 16 de cada tipo, más 16 sin categoría (con 20 días hacen falta 12 distintas por fila)
const tipos = [[1, 'POROTOS'], [2, 'POLLO'], [3, 'PESCADO'], [4, 'TOMATE'], [6, 'MANZANA']];
const recetas = [];
const asignaciones = { categorias: {}, corregidas: {}, evitar: {} };
let id = 1;
for (const [cat, nombre] of tipos) {
  for (let k = 1; k <= 16; k++, id++) {
    recetas.push({ id, nombre: `${nombre} ${k}` });
    asignaciones.categorias[id] = [cat];
  }
}
for (let k = 1; k <= 16; k++, id++) recetas.push({ id, nombre: `AGUA ${k}` });
/** Id de la receta por nombre: rid('POLLO', 2) */
const rid = (nombre, k) => recetas.find((r) => r.nombre === `${nombre} ${k}`).id;
asignaciones.evitar[rid('POROTOS', 3)] = ['MANI']; // POROTOS 3 tiene maní

const menuBase = { dias: 5, semanas: 4, fecha_inicio: null, opciones: 1, entradas: 1, dias_sin_repetir: 5, reglas: [] };
const nombreReceta = (rid) => recetas.find((r) => r.id === rid)?.nombre;
const filas = [
  { tiempo: 'almuerzo', componente: 'entrada', opcion: 1 },
  { tiempo: 'almuerzo', componente: 'principal', opcion: 1 },
  { tiempo: 'almuerzo', componente: 'principal', opcion: 2 },
  { tiempo: 'almuerzo', componente: 'postre', opcion: 1 },
];
const aItems = (mapa) => Object.entries(mapa).map(([k, receta_id]) => {
  const [dia, tiempo, componente, opcion] = k.split('|');
  return { dia: Number(dia), tiempo, componente, opcion: Number(opcion), receta_id };
});
// Azar con semilla, para que las pruebas den siempre lo mismo
function azarFijo(semilla = 7) {
  let s = semilla;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// --- buscador ---
test('buscador sin texto: devuelve todas las recetas, sin repetir ni dejar fuera', () => {
  const sugeridas = new Set([1, 2, 3]);
  const r = buscarRecetas({ recetas, texto: '', sugeridas });
  const ids = [...r.sugeridas, ...r.otras].map((x) => x.id);
  assert.equal(ids.length, recetas.length);
  assert.equal(new Set(ids).size, recetas.length);
  assert.deepEqual(r.sugeridas.map((x) => x.id), [1, 2, 3]);
});

test('buscador: ignora tildes y mayúsculas, y exige todas las palabras', () => {
  const lista = [{ id: 1, nombre: 'POROTOS CON RIENDAS' }, { id: 2, nombre: 'Porotos granados' }, { id: 3, nombre: 'Ají de gallina' }];
  const nada = new Set();
  assert.deepEqual(buscarRecetas({ recetas: lista, texto: 'poró', sugeridas: nada }).otras.map((x) => x.id), [1, 2]);
  assert.deepEqual(buscarRecetas({ recetas: lista, texto: 'aji gallina', sugeridas: nada }).otras.map((x) => x.id), [3]);
  assert.deepEqual(buscarRecetas({ recetas: lista, texto: 'riendas poroto', sugeridas: nada }).otras.map((x) => x.id), [1]);
});

// --- evaluación por opción ---
test('cada opción se evalúa por separado: solo avisa la que no cumple', () => {
  const menu = { ...menuBase, semanas: 1, opciones: 2, reglas: [{ categoria_id: 1, veces: 1, limite: 'max', periodo: 'semana' }] };
  const mapa = {
    [clave(0, 'almuerzo', 'principal', 1)]: rid('POROTOS', 1), // opción 1: dos leguminosas
    [clave(1, 'almuerzo', 'principal', 1)]: rid('POROTOS', 2),
    [clave(0, 'almuerzo', 'principal', 2)]: rid('POROTOS', 4), // opción 2: una sola
  };
  const r = evaluar({ menu, items: aItems(mapa), categorias, asignaciones, nombreReceta });
  const fallas = r.reglas.filter((x) => !x.ok).map((x) => x.texto);
  assert.equal(fallas.length, 1);
  assert.match(fallas[0], /^Opción 1 · Leguminosas/);
  assert.ok(r.marcadas.has(clave(0, 'almuerzo', 'principal', 1)));
  assert.ok(!r.marcadas.has(clave(0, 'almuerzo', 'principal', 2)));
});

test('dos opciones juntas no cumplen un mínimo: cada una debe cumplirlo sola', () => {
  const menu = { ...menuBase, semanas: 1, opciones: 2, reglas: [{ categoria_id: 2, veces: 2, limite: 'min', periodo: 'semana' }] };
  const mapa = { [clave(0, 'almuerzo', 'principal', 1)]: rid('POLLO', 1), [clave(1, 'almuerzo', 'principal', 2)]: rid('POLLO', 2) }; // un pollo en cada opción
  const fallas = evaluar({ menu, items: aItems(mapa), categorias, asignaciones, nombreReceta }).reglas.filter((x) => !x.ok);
  assert.equal(fallas.length, 2);
});

test('las reglas de platos compartidos (entrada) se avisan una sola vez', () => {
  const menu = { ...menuBase, semanas: 1, opciones: 2, reglas: [{ categoria_id: 4, veces: 3, limite: 'min', periodo: 'semana' }] };
  const r = evaluar({ menu, items: aItems({ [clave(0, 'almuerzo', 'entrada', 1)]: rid('TOMATE', 1) }), categorias, asignaciones, nombreReceta });
  const fallas = r.reglas.filter((x) => !x.ok);
  assert.equal(fallas.length, 1);
  assert.doesNotMatch(fallas[0].texto, /Opción/);
});

test('avisa platos principales repetidos, la misma receta en dos opciones y los alimentos a evitar', () => {
  const menu = { ...menuBase, semanas: 1, opciones: 2 };
  const mapa = {
    [clave(0, 'almuerzo', 'principal', 1)]: rid('PESCADO', 1),
    [clave(3, 'almuerzo', 'principal', 1)]: rid('PESCADO', 1),
    [clave(0, 'almuerzo', 'postre', 1)]: rid('MANZANA', 1), // la fruta repetida no se avisa
    [clave(2, 'almuerzo', 'postre', 1)]: rid('MANZANA', 1),
    [clave(1, 'almuerzo', 'principal', 1)]: rid('POLLO', 2),
    [clave(1, 'almuerzo', 'principal', 2)]: rid('POLLO', 2),
    [clave(2, 'almuerzo', 'principal', 1)]: rid('POROTOS', 3),
  };
  const r = evaluar({ menu, items: aItems(mapa), categorias, asignaciones, nombreReceta });
  assert.ok(r.repetidos.some((t) => t.startsWith('PESCADO 1')));
  assert.ok(!r.repetidos.some((t) => t.startsWith('MANZANA')));
  assert.ok(r.repetidos.some((t) => t.includes('misma receta en dos opciones')));
  assert.equal(r.evitar.length, 1);
});

// --- completar automáticamente ---
const reglasFactibles = [
  { categoria_id: 1, veces: 1, limite: 'max', periodo: 'semana' }, // leguminosas: máx. 1 por semana
  { categoria_id: 2, veces: 2, limite: 'min', periodo: 'semana' }, // ave: mín. 2 por semana
  { categoria_id: 3, veces: 4, limite: 'min', periodo: 'mes' }, // pescado: mín. 4 en la minuta
  { categoria_id: 4, veces: 6, limite: 'min', periodo: 'mes' }, // tomate: mín. 6
  { categoria_id: 6, veces: 10, limite: 'min', periodo: 'mes' }, // fruta: mín. 10
];

test('completar: llena todo y cumple todas las reglas cuando es posible (2 opciones)', () => {
  const menu = { ...menuBase, opciones: 2, dias_sin_repetir: 12, reglas: reglasFactibles };
  for (let semilla = 1; semilla <= 20; semilla++) {
    const { asignadas, vacias } = completar({ menu, filas, asignadas: {}, recetas, categorias, asignaciones, azar: azarFijo(semilla) });
    assert.equal(vacias, 0, `semilla ${semilla}: quedaron casillas vacías`);
    assert.equal(Object.keys(asignadas).length, filas.length * 20);
    const r = evaluar({ menu, items: aItems(asignadas), categorias, asignaciones, nombreReceta });
    assert.deepEqual(r.reglas.filter((x) => !x.ok), [], `semilla ${semilla}: no cumple`);
    assert.equal(r.evitar.length, 0, `semilla ${semilla}: usó una receta con alimentos a evitar`);
    assert.equal(r.repetidos.length, 0, `semilla ${semilla}: repitió antes de 12 días`);
  }
});

test('completar: respeta lo que ya estaba puesto', () => {
  const menu = { ...menuBase, opciones: 2, reglas: reglasFactibles };
  const puesta = { [clave(0, 'almuerzo', 'principal', 1)]: rid('POLLO', 1) };
  const { asignadas } = completar({ menu, filas, asignadas: puesta, recetas, categorias, asignaciones, azar: azarFijo() });
  assert.equal(asignadas[clave(0, 'almuerzo', 'principal', 1)], rid('POLLO', 1));
});

test('completar: si una regla es imposible, no se cae y el aviso la muestra', () => {
  // mín. 10 de fruta en una minuta de 5 días no se puede
  const menu = { ...menuBase, semanas: 1, reglas: [{ categoria_id: 6, veces: 10, limite: 'min', periodo: 'mes' }] };
  const { asignadas } = completar({ menu, filas, asignadas: {}, recetas, categorias, asignaciones, azar: azarFijo() });
  const fallas = evaluar({ menu, items: aItems(asignadas), categorias, asignaciones, nombreReceta }).reglas.filter((x) => !x.ok);
  assert.equal(fallas.length, 1);
});

// --- ajustes tras probar la minuta del cliente ---
test('días sin repetir: 0 desactiva el aviso, y con 5 solo avisa dentro de 5 días', () => {
  const mapa = { [clave(0, 'almuerzo', 'principal', 1)]: rid('POLLO', 1), [clave(6, 'almuerzo', 'principal', 1)]: rid('POLLO', 1) };
  const items = aItems(mapa);
  assert.equal(evaluar({ menu: { ...menuBase, dias_sin_repetir: 0 }, items, categorias, asignaciones, nombreReceta }).repetidos.length, 0);
  assert.equal(evaluar({ menu: { ...menuBase, dias_sin_repetir: 5 }, items, categorias, asignaciones, nombreReceta }).repetidos.length, 0);
  assert.equal(evaluar({ menu: { ...menuBase, dias_sin_repetir: 7 }, items, categorias, asignaciones, nombreReceta }).repetidos.length, 1);
});

test('dos entradas por día: las dos cuentan para las reglas', () => {
  const menu = { ...menuBase, semanas: 1, entradas: 2, reglas: [{ categoria_id: 4, veces: 2, limite: 'min', periodo: 'semana' }] };
  const mapa = { [clave(0, 'almuerzo', 'entrada', 1)]: rid('TOMATE', 1), [clave(0, 'almuerzo', 'entrada', 2)]: rid('TOMATE', 2) };
  assert.deepEqual(evaluar({ menu, items: aItems(mapa), categorias, asignaciones, nombreReceta }).reglas.filter((x) => !x.ok), []);
});

test('una categoría con varios componentes cuenta en todos ellos (leguminosas en el acompañamiento)', () => {
  const menu = { ...menuBase, semanas: 1, reglas: [{ categoria_id: 1, veces: 2, limite: 'min', periodo: 'semana' }] };
  const mapa = { [clave(0, 'almuerzo', 'principal', 1)]: rid('POROTOS', 1), [clave(1, 'almuerzo', 'acompanamiento', 1)]: rid('POROTOS', 2) };
  const r = evaluar({ menu, items: aItems(mapa), categorias, asignaciones, nombreReceta });
  assert.deepEqual(r.reglas.filter((x) => !x.ok), []);
  assert.equal(r.sinCategoria, 0);
});

test('completar: una categoría que busca solo en ingredientes (aceite, sal) no hace que la receta sirva para ese componente', () => {
  const cats = [...categorias, { id: 9, nombre: 'Aceite', componentes: ['entrada'], buscar_en: 'ingredientes' }];
  const asig = { ...asignaciones, categorias: { ...asignaciones.categorias } };
  for (const r of recetas.filter((x) => x.nombre.startsWith('POLLO'))) asig.categorias[r.id] = [2, 9]; // pollo con aceite
  const menu = { ...menuBase, semanas: 1 };
  const { asignadas } = completar({ menu, filas: [{ tiempo: 'almuerzo', componente: 'entrada', opcion: 1 }], asignadas: {}, recetas, categorias: cats, asignaciones: asig, azar: azarFijo() });
  for (const id of Object.values(asignadas)) assert.ok(!nombreReceta(id).startsWith('POLLO'), `puso ${nombreReceta(id)} como entrada`);
});

test('opciones por tiempo: almuerzo con 2 y cena con 1; la opción 2 usa la cena 1', () => {
  const menu = {
    ...menuBase, semanas: 1, opciones: 2,
    tiempos: [{ id: 'almuerzo', opciones: 2 }, { id: 'cena', opciones: 1 }],
    reglas: [{ categoria_id: 2, veces: 2, limite: 'min', periodo: 'semana' }], // ave: mín. 2 en cada opción
  };
  const it = (dia, tiempo, opcion, receta_id) => ({ dia, tiempo, componente: 'principal', opcion, receta_id });
  // Almuerzo 1 y 2 con pollo; la cena (única) con pollo: cada opción suma 2
  const items = [it(0, 'almuerzo', 1, rid('POLLO', 1)), it(0, 'almuerzo', 2, rid('POLLO', 2)), it(1, 'cena', 1, rid('POLLO', 3))];
  assert.deepEqual(evaluar({ menu, items, categorias, asignaciones, nombreReceta }).reglas.filter((x) => !x.ok), []);
  // Sin la cena, ninguna opción llega a 2
  const sinCena = evaluar({ menu, items: items.slice(0, 2), categorias, asignaciones, nombreReceta }).reglas.filter((x) => !x.ok);
  assert.equal(sinCena.length, 2);
});
