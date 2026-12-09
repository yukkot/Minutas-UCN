// Pruebas de la plantilla base (datos) y de su recorte a una minuta nueva. No necesitan base de datos.
// Ejecutar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { recortarPlantilla } from '../src/services/plantillas.recorte.js';

const base = JSON.parse(await readFile(new URL('../src/datos/plantilla-base.json', import.meta.url), 'utf8'));
const { dias, semanas, tiempos, dias_sin_repetir: ventana } = base.configuracion;
const casilla = (dia, componente, opcion = 1) =>
  base.items.find((i) => i.dia === dia && i.componente === componente && i.opcion === opcion);

test('plantilla base: todas las casillas llenas, con código de receta del catálogo', () => {
  for (let dia = 0; dia < dias * semanas; dia++) {
    for (const t of tiempos) {
      for (const c of t.componentes) assert.ok(casilla(dia, c), `falta ${c} el día ${dia}`);
    }
    assert.ok(casilla(dia, 'entrada', 2), `falta entrada 2 el día ${dia}`);
  }
  for (const i of base.items) assert.match(i.codigo, /^\d{2}\.\d{2}\.\d{2}\.\d{4}$/, i.receta);
});

test('plantilla base: dos entradas distintas por día y sin repetir principal ni acompañamiento', () => {
  for (let dia = 0; dia < dias * semanas; dia++) {
    assert.notEqual(casilla(dia, 'entrada', 1).codigo, casilla(dia, 'entrada', 2).codigo, `día ${dia}`);
  }
  for (const c of ['principal', 'acompanamiento']) {
    const lista = base.items.filter((i) => i.componente === c);
    for (const a of lista) {
      for (const b of lista) {
        if (a !== b && a.codigo === b.codigo) assert.ok(Math.abs(a.dia - b.dia) >= ventana, `${a.receta}: días ${a.dia} y ${b.dia}`);
      }
    }
  }
});

test('plantilla base: cada producto unido una vez, con alimento y fuente o marcado como no alimento', () => {
  const productos = base.uniones.map((u) => u.producto);
  assert.equal(new Set(productos).size, productos.length);
  for (const u of base.uniones) {
    assert.ok(u.no_alimento || (u.alimento && u.fuente), u.producto);
    if (u.gramos_unidad !== undefined) assert.ok(u.gramos_unidad > 0, u.producto);
  }
});

test('recorte: lunes a viernes, solo almuerzo sin bebestible, 6 semanas (se repite en ciclo)', () => {
  const plantilla = { dias, semanas, items: base.items.map((i) => ({ ...i, receta_id: i.codigo })) };
  const menu = { dias: 5, semanas: 6, entradas: 1,
    tiempos: [{ id: 'almuerzo', opciones: 1, componentes: ['entrada', 'principal', 'acompanamiento', 'postre'] }] };
  const items = recortarPlantilla(plantilla, menu);
  assert.equal(items.length, 5 * 6 * 4);
  assert.ok(items.every((i) => i.tiempo === 'almuerzo' && i.opcion === 1 && i.componente !== 'bebestible'));
  // Semana 6 = semana 1 de la plantilla (tiene 5); el sábado y domingo no se copian
  const lunes = (dia) => items.filter((i) => i.dia === dia).map((i) => `${i.componente}:${i.receta_id}`).sort();
  assert.deepEqual(lunes(25), lunes(0));
  assert.equal(items.find((i) => i.dia === 5 && i.componente === 'principal').receta_id, casilla(7, 'principal').codigo);
});
