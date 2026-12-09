// Fase 3: ingredientes de las recetas con su alimento de la tabla de composición y sus gramos.
// Los nutrientes se calculan en pantalla: valor del alimento × gramos al plato ÷ porción del alimento.
import { query } from '../db/pool.js';
import { HttpError } from '../utils/HttpError.js';
import { normalizar } from '../utils/texto.js';
import { prepararAlimentos, sugerir } from './fase3.sugerencias.js';

/** Clave del producto: su código del PDF, o el nombre si no tiene código. */
export const claveProducto = (codigo, nombre) => (codigo ? String(codigo) : `N:${normalizar(nombre)}`);

const GRAMOS_POR = { KG: 1000, L: 1000, LT: 1000, G: 1, GR: 1, ML: 1, CC: 1 };

/** Envase o insumo: lo elegido a mano, o (automático) código del PDF que empieza con "2.". */
const esNoAlimento = (union, codigo) => union?.no_alimento ?? String(codigo ?? '').startsWith('2.');

/** Lista liviana de alimentos para el buscador. */
export async function alimentos() {
  const { rows } = await query('SELECT id, codigo, nombre, fuente FROM ingredientes ORDER BY nombre, id');
  return rows;
}

/**
 * Ingredientes de las recetas pedidas: { [receta_id]: [{ producto, producto_nombre, cantidad, unidad,
 *   gramos_bruto, gramos_neto, gramos_unidad, alimento | null, sugerencias, no_alimento }] }
 * gramos_bruto es null si la unidad es "UN" y aún no se sabe cuánto pesa una unidad.
 */
export async function detalle(recetaIds) {
  const ids = recetaIds.map(Number).filter(Number.isInteger);
  if (!ids.length) return {};
  const { rows: lineas } = await query(
    `SELECT receta_id, orden, producto_codigo, producto_nombre, cantidad, unidad, aprovechamiento_limpieza_pct
     FROM receta_ingredientes WHERE receta_id = ANY($1) ORDER BY receta_id, orden`,
    [ids],
  );
  const claves = [...new Set(lineas.map((l) => claveProducto(l.producto_codigo, l.producto_nombre)))];
  const { rows: uniones } = await query(
    `SELECT pa.producto, pa.gramos_unidad, pa.no_alimento, i.id, i.codigo, i.nombre, i.fuente, i.porcion_g, i.nutrientes
     FROM producto_alimento pa LEFT JOIN ingredientes i ON i.id = pa.ingrediente_id
     WHERE pa.producto = ANY($1)`,
    [claves],
  );
  const union = Object.fromEntries(uniones.map((u) => [u.producto, u]));

  // Sugerencias solo para los productos sin alimento
  let preparados = null;
  const sugerencias = {};
  for (const l of lineas) {
    const clave = claveProducto(l.producto_codigo, l.producto_nombre);
    if (union[clave]?.id || clave in sugerencias || esNoAlimento(union[clave], l.producto_codigo)) continue;
    preparados ??= prepararAlimentos(await alimentos());
    sugerencias[clave] = sugerir(l.producto_nombre, preparados);
  }

  const resultado = {};
  for (const l of lineas) {
    const producto = claveProducto(l.producto_codigo, l.producto_nombre);
    const u = union[producto];
    const unidad = normalizar(l.unidad);
    const factor = unidad === 'UN' ? (u?.gramos_unidad ? Number(u.gramos_unidad) : null) : GRAMOS_POR[unidad] ?? null;
    const bruto = factor === null ? null : Number(l.cantidad) * factor;
    const limpieza = l.aprovechamiento_limpieza_pct === null ? 100 : Number(l.aprovechamiento_limpieza_pct);
    (resultado[l.receta_id] ??= []).push({
      orden: l.orden,
      producto,
      producto_nombre: l.producto_nombre,
      cantidad: Number(l.cantidad),
      unidad: l.unidad,
      gramos_unidad: u?.gramos_unidad ? Number(u.gramos_unidad) : null,
      gramos_bruto: bruto,
      gramos_neto: bruto === null ? null : (bruto * limpieza) / 100,
      alimento: u?.id ? { id: u.id, codigo: u.codigo, nombre: u.nombre, fuente: u.fuente, porcion_g: Number(u.porcion_g), nutrientes: u.nutrientes } : null,
      sugerencias: u?.id ? [] : sugerencias[producto] ?? [],
      no_alimento: esNoAlimento(u, l.producto_codigo),
    });
  }
  return resultado;
}

/**
 * Une un producto con un alimento, guarda el peso de una unidad y/o lo marca como "no es alimento"
 * (no_alimento: true, false o null = automático). Todo vacío = deshacer.
 */
export async function unir({ producto, ingrediente_id, gramos_unidad, no_alimento = null }) {
  if (!producto) throw new HttpError(400, 'Falta el producto');
  const alimento = ingrediente_id === null || ingrediente_id === undefined || ingrediente_id === '' ? null : Number(ingrediente_id);
  const gramos = gramos_unidad === null || gramos_unidad === undefined || gramos_unidad === '' ? null : Number(gramos_unidad);
  if (gramos !== null && !(gramos > 0)) throw new HttpError(400, 'Los gramos por unidad deben ser mayores que 0');
  const marca = no_alimento === null || no_alimento === undefined ? null : Boolean(no_alimento);
  if (alimento === null && gramos === null && marca === null) {
    await query('DELETE FROM producto_alimento WHERE producto = $1', [producto]);
    return;
  }
  await query(
    `INSERT INTO producto_alimento (producto, ingrediente_id, gramos_unidad, no_alimento) VALUES ($1, $2, $3, $4)
     ON CONFLICT (producto) DO UPDATE SET ingrediente_id = EXCLUDED.ingrediente_id, gramos_unidad = EXCLUDED.gramos_unidad,
       no_alimento = EXCLUDED.no_alimento`,
    [producto, alimento, gramos, marca],
  );
}
