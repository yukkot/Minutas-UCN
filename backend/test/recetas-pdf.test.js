// Pruebas del lector de recetas en PDF. No necesitan base de datos.
// Ejecutar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { parsearPaginas, leerRecetasPdf, aNumero } from '../src/formatos/recetas-pdf.js';

// El PDF de ejemplo no se sube al repositorio: si no está, las pruebas que lo leen se omiten
const EJEMPLO = new URL('../../docs/ejemplos/recetas.pdf', import.meta.url);
const SIN_EJEMPLO = existsSync(EJEMPLO) ? false : 'falta docs/ejemplos/recetas.pdf (no se sube al repositorio)';

// Líneas tal como las reconstruye extraerLineas() desde el PDF
const ENCABEZADO = [
  'Receta Emisión: 25-11-2025 12:26',
  'Página: 1 / 2180',
];
const TABLA = [
  'Producto Cantidad UN Ganancia Aprob. Cocción Pérdida de Aprob. Limpieza Pérdida por Tiempo Cantidad req.',
  'Cocción (%) (%) Limpieza (%) (%) descongelación',
  '(%)',
];
const PIE = ['25/11/2025', '12:26:50'];
const pagina = (plato, ingredientes) => [...ENCABEZADO, plato, ...TABLA, ...ingredientes, ...PIE];

const VACUNO = 'Plato: 01.01.01.0000VACUNO GANSO ASADO Cant. por persona 0,15000 KG Medida Casera';
const ING_1 = '1.01.01.015.00 Vacuno Ganso (V) KG 0,18000 KG 0,00 100,00 0,00 100,00 0,00 00:00 0,18000 KG';
const ING_2 = '1.05.01.020.00 Aceite Vegetal L 0,00500 L 0,00 100,00 0,00 100,00 0,00 0,00500 L';

test('interpreta un plato con sus ingredientes', () => {
  const { filas, avisos } = parsearPaginas([pagina(VACUNO, [ING_1, ING_2])]);
  assert.deepEqual(avisos, []);
  assert.equal(filas.length, 1);
  const r = filas[0];
  assert.equal(r.codigo, '01.01.01.0000');
  assert.equal(r.nombre, 'VACUNO GANSO ASADO');
  assert.equal(r.porcion_cantidad, 0.15);
  assert.equal(r.porcion_unidad, 'KG');
  assert.equal(r.pagina, 1);
  assert.equal(r.ingredientes.length, 2);
  assert.deepEqual(r.ingredientes[0], {
    orden: 1,
    producto_codigo: '1.01.01.015.00',
    producto_nombre: 'Vacuno Ganso (V) KG',
    cantidad: 0.18,
    unidad: 'KG',
    ganancia_coccion_pct: 0,
    aprovechamiento_coccion_pct: 100,
    perdida_limpieza_pct: 0,
    aprovechamiento_limpieza_pct: 100,
    perdida_descongelacion_pct: 0,
    tiempo_descongelacion: '00:00',
    cantidad_requerida: 0.18,
    unidad_requerida: 'KG',
  });
  assert.equal(r.ingredientes[1].tiempo_descongelacion, null);
});

test('plato sin cantidad por persona y unidades equivalentes (LT = L)', () => {
  const { filas } = parsearPaginas([pagina(
    'Plato: 01.08.01.0037LENTEJAS PRIMAVERA Cant. por persona % Medida Casera',
    ['1.05.01.020.00 Aceite Vegetal LT 0,00500 LT 0,00 100,00 0,00 100,00 0,00 0,00500 LT'],
  )]);
  assert.equal(filas[0].porcion_cantidad, null);
  assert.equal(filas[0].porcion_unidad, '%');
  assert.equal(filas[0].ingredientes[0].unidad, 'L');
});

test('plato sin receta registrada: se guarda con aviso y sin ingredientes', () => {
  const { filas, avisos } = parsearPaginas([pagina(
    'Plato: 03.02.01.0001POSTRE X Cant. por persona UN Medida Casera',
    ['El plato no tiene receta registrada'],
  )]);
  assert.equal(filas.length, 1);
  assert.equal(filas[0].sin_receta, true);
  assert.equal(filas[0].ingredientes.length, 0);
  assert.match(avisos[0].mensaje, /no tiene receta registrada/);
});

test('una receta que sigue en la página siguiente junta todos sus ingredientes', () => {
  const { filas } = parsearPaginas([
    pagina(VACUNO, [ING_1]),
    [...ENCABEZADO, ...TABLA, ING_2, ...PIE], // continuación sin "Plato:"
  ]);
  assert.equal(filas.length, 1);
  assert.equal(filas[0].ingredientes.length, 2);
  assert.equal(filas[0].ingredientes[1].orden, 2);
});

test('omite platos repetidos y avisa líneas de ingrediente que no se entienden', () => {
  const { filas, avisos, omitidas } = parsearPaginas([
    pagina(VACUNO, [ING_1, '1.05.12.000.00 Aji Color KG texto raro']),
    pagina(VACUNO, [ING_2]),
  ]);
  assert.equal(filas.length, 1);
  assert.equal(omitidas, 1);
  assert.ok(avisos.some((a) => a.fila === 1 && /no reconocida/.test(a.mensaje)));
  assert.ok(avisos.some((a) => a.fila === 2 && /repetido.*página 1/.test(a.mensaje)));
});

test('números con coma decimal y separador de miles', () => {
  assert.equal(aNumero('0,18000'), 0.18);
  assert.equal(aNumero('1.234,5'), 1234.5);
  assert.equal(aNumero('100,00'), 100);
  assert.equal(aNumero(''), null);
});

test('lee el PDF de ejemplo', { skip: SIN_EJEMPLO }, async () => {
  // docs/ejemplos/recetas.pdf: 11 páginas del reporte real (incluye 2 platos sin receta)
  const r = await leerRecetasPdf(await readFile(EJEMPLO));
  assert.equal(r.formato, 'recetas-pdf@1');
  assert.equal(r.totalPaginas, 11);
  assert.equal(r.filas.length, 11);
  assert.equal(r.filas.filter((f) => f.sin_receta).length, 2);
  assert.equal(r.filas[0].nombre, 'VACUNO GANSO ASADO');
  assert.equal(r.filas[0].ingredientes.length, 10);
  assert.equal(r.filas[0].ingredientes[9].producto_nombre, 'Sal Fina KG');
});

test('lee solo las primeras páginas cuando se pide (vista previa) e informa el avance', { skip: SIN_EJEMPLO }, async () => {
  const avances = [];
  const r = await leerRecetasPdf(await readFile(EJEMPLO), {
    maxPaginas: 3,
    alAvanzar: async (leidas, total) => { avances.push(`${leidas}/${total}`); },
  });
  assert.equal(r.paginasLeidas, 3);
  assert.equal(r.filas.length, 3);
  assert.deepEqual(avances, ['1/11', '2/11', '3/11']);
});

test('rechaza un archivo que no es PDF', async () => {
  await assert.rejects(leerRecetasPdf(Buffer.from('no soy un pdf')), (e) => e.status === 422);
});