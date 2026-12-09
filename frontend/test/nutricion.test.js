// Comprueba que el cálculo de la fase 3 da lo mismo que la ficha del cliente (ENSALADA SURTIDA, hoja 01-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sumar, valor } from '../src/nutricion.js';

// Valores por 100 g de la tabla de composición del cliente (hoja "Alimentos")
const ALIMENTOS = {
  REPOLLO: { energia: 31, proteinas: 1.8 }, // TCQA$1997
  'BETARRAGA COCIDA': { energia: 27, proteinas: 2.57 }, // TCQA$1997
  'ZAPALLO ITALIANO': { energia: 17, proteinas: 1.2 }, // TCA - 2018
};
const linea = (nombre, gramos) => ({ gramos_neto: gramos, alimento: { porcion_g: 100, nutrientes: ALIMENTOS[nombre] } });

test('ensalada surtida: mismas kcal y proteínas que la ficha del cliente', () => {
  const lineas = [linea('REPOLLO', 40), linea('BETARRAGA COCIDA', 50), linea('ZAPALLO ITALIANO', 30)];
  assert.equal(Math.round(valor(lineas[0], 'energia') * 100) / 100, 12.4);
  const t = sumar(lineas, ['energia', 'proteinas']);
  assert.equal(Math.round(t.energia * 100) / 100, 31);
  // El cliente muestra 2,37: es 2,365 redondeado por Excel (mismo valor interno)
  assert.ok(Math.abs(t.proteinas - 2.365) < 1e-9);
});

test('sin alimento o sin gramos: el valor queda sin dato (null) y suma 0', () => {
  assert.equal(valor({ gramos_neto: 10, alimento: null }, 'energia'), null);
  assert.equal(valor({ gramos_neto: null, alimento: { porcion_g: 100, nutrientes: { energia: 50 } } }, 'energia'), null);
  assert.equal(valor({ gramos_neto: 10, alimento: { porcion_g: 100, nutrientes: { energia: null } } }, 'energia'), null);
  assert.deepEqual(sumar([{ gramos_neto: 10, alimento: null }], ['energia']), { energia: 0 });
});
