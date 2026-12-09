// Sugiere el alimento de la tabla de composición para un producto de receta, por parecido de nombre.
// Ej.: "Cebolla entera preelaborada KG" -> "CEBOLLA". Solo es una sugerencia: el usuario la confirma.
import { normalizar } from '../utils/texto.js';

// Palabras que no ayudan a reconocer el alimento (unidades, formato de compra)
const RUIDO = new Set(['KG', 'L', 'LT', 'UN', 'GR', 'G', 'CC', 'ML', 'DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS', 'CON', 'Y', 'EN', 'A', 'AL',
  'ENTERA', 'ENTERO', 'PREELABORADA', 'PREELABORADO', 'PRE', 'ELAB', 'IQF', 'GRANEL', 'BOLSA', 'CAJA', 'SACHET', 'FORMATO',
  'X', 'V', 'C', 'S', 'TIPO', 'MARCA', 'NATURAL', 'FRESCO', 'FRESCA']);

// Abreviaturas frecuentes en los productos del PDF
const ABREVIATURAS = {
  YOGUR: 'YOGURT', GALL: 'GALLETA', CONG: 'CONGELADO', DESH: 'DESHIDRATADO',
  FID: 'FIDEO', VERMICELLI: 'FIDEO', SPAGHETTI: 'FIDEO', TALLARIN: 'FIDEO', SUPREMA: 'PECHUGA', ALMIDON: 'MAICENA',
};

/** Palabras útiles del nombre, sin plural simple: "Cebollas enteras KG" -> ["CEBOLLA"] */
export function palabras(nombre) {
  return normalizar(nombre).replace(/\([^)]*\)/g, ' ').split(/[^A-Z0-9]+/)
    .filter((p) => p.length > 1 && !RUIDO.has(p) && !/^\d+$/.test(p))
    .map((p) => ABREVIATURAS[p] ?? p)
    .map((p) => (p.length > 4 && p.endsWith('ES') ? p.slice(0, -2) : p.length > 3 && p.endsWith('S') ? p.slice(0, -1) : p));
}

/** Prepara los alimentos una vez: [{ id, nombre, fuente, palabras }] */
export const prepararAlimentos = (alimentos) => alimentos.map((a) => ({ ...a, palabras: palabras(a.nombre) }));

/**
 * Mejores alimentos para un producto: puntaje = palabras en común, con más peso a la primera palabra
 * del producto (suele ser el alimento: "Pimiento morrón rojo" -> PIMIENTO). Desempata el nombre más corto.
 */
export function sugerir(productoNombre, alimentos, cantidad = 5) {
  const buscadas = palabras(productoNombre);
  if (!buscadas.length) return [];
  return alimentos
    .map((a) => {
      const comunes = buscadas.filter((p) => a.palabras.includes(p));
      if (!comunes.length) return null;
      const puntaje = comunes.length / buscadas.length + (a.palabras.includes(buscadas[0]) ? 1 : 0)
        - (a.palabras.length - comunes.length) * 0.05;
      return { id: a.id, nombre: a.nombre, fuente: a.fuente, puntaje: Math.round(puntaje * 100) / 100 };
    })
    .filter(Boolean)
    .sort((x, y) => y.puntaje - x.puntaje || x.nombre.length - y.nombre.length)
    .slice(0, cantidad);
}
