import { query, withTransaction } from '../db/pool.js';
import { HttpError } from '../utils/HttpError.js';
import { FORMATO_ALIMENTOS } from '../formatos/alimentos.js';
import * as listas from './listas.service.js';

const MAX_POR_PAGINA = 500;
const COLUMNAS = `i.id, i.lista_id, l.nombre AS lista_nombre, i.codigo, i.nombre, i.fuente, i.porcion_g,
  i.nutrientes, i.importacion_id, i.actualizado_en`;

/**
 * Lista ingredientes paginados.
 * @returns {{ total, pagina, por_pagina, items }}
 */
export async function listar({ listaId = null, q = null, pagina = 1, porPagina = 50 } = {}) {
  const por = Math.min(Math.max(Number(porPagina) || 50, 1), MAX_POR_PAGINA);
  const pag = Math.max(Number(pagina) || 1, 1);

  // Búsqueda por nombre o fuente (parcial) o por código (exacto)
  const where = `($1::int IS NULL OR i.lista_id = $1)
    AND ($2::text IS NULL OR i.nombre ILIKE '%' || $2 || '%' OR i.fuente ILIKE '%' || $2 || '%' OR i.codigo::text = $2)`;
  const params = [listaId, q || null];

  const [{ rows: [{ total }] }, { rows: items }] = await Promise.all([
    query(`SELECT count(*)::int AS total FROM ingredientes i WHERE ${where}`, params),
    query(
      `SELECT ${COLUMNAS} FROM ingredientes i JOIN listas l ON l.id = i.lista_id
       WHERE ${where}
       ORDER BY i.nombre, l.nombre, i.id
       LIMIT $3 OFFSET $4`,
      [...params, por, (pag - 1) * por],
    ),
  ]);

  return { total, pagina: pag, por_pagina: por, items };
}

export async function obtener(id, db = { query }) {
  const { rows: [fila] } = await db.query(
    `SELECT ${COLUMNAS} FROM ingredientes i JOIN listas l ON l.id = i.lista_id WHERE i.id = $1`,
    [id],
  );
  if (!fila) throw new HttpError(404, 'Ingrediente no encontrado');
  return fila;
}

/**
 * Valida un ingrediente con las MISMAS reglas que el Excel (formatos/alimentos.js):
 * tipos, mínimos y campos obligatorios. Devuelve { codigo, fuente, nombre, porcion_g, nutrientes }.
 */
function validar(datos) {
  const errores = [];
  const limpio = { nutrientes: {} };
  for (const col of FORMATO_ALIMENTOS.columnas) {
    const crudo = col.grupo ? datos.nutrientes?.[col.clave] : datos[col.clave];
    let valor = crudo === undefined || crudo === null || String(crudo).trim() === '' ? null : crudo;
    if (valor !== null && col.tipo === 'texto') {
      valor = String(valor).trim();
    } else if (valor !== null) {
      const n = typeof valor === 'number' ? valor : Number(String(valor).trim().replace(',', '.'));
      if (!Number.isFinite(n)) { errores.push(`${col.etiqueta}: debe ser un número`); continue; }
      if (col.tipo === 'entero' && !Number.isInteger(n)) { errores.push(`${col.etiqueta}: debe ser un número entero`); continue; }
      if (col.min !== undefined && n < col.min) {
        errores.push(`${col.etiqueta}: debe ser ${col.min > 0 && col.min < 1 ? 'mayor que 0' : `mayor o igual a ${col.min}`}`);
        continue;
      }
      valor = n;
    }
    if (valor === null && col.obligatorio) errores.push(`${col.etiqueta} es obligatorio`);
    if (col.grupo) limpio.nutrientes[col.clave] = valor;
    else limpio[col.clave] = valor;
  }
  if (errores.length) throw new HttpError(400, 'Revisa los datos del alimento', { errores });
  return limpio;
}

/** Traduce el choque de código dentro de la lista a un mensaje claro. */
async function conCodigoUnico(fn, codigo) {
  try {
    return await fn();
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, `Ya existe un alimento con el código ${codigo} en esa lista`);
    throw err;
  }
}

export async function crear(datos) {
  const listaId = datos.lista_id;
  if (!listaId) throw new HttpError(400, 'Indica la lista del alimento ("lista_id")');
  const a = validar(datos);
  const id = await withTransaction(async (db) => {
    await listas.exigirTipo(listaId, 'ingredientes', db);
    const { rows: [fila] } = await conCodigoUnico(() => db.query(
      `INSERT INTO ingredientes (lista_id, codigo, nombre, fuente, porcion_g, nutrientes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [listaId, a.codigo, a.nombre, a.fuente, a.porcion_g, JSON.stringify(a.nutrientes)],
    ), a.codigo);
    await listas.marcarActualizadas([listaId], db);
    return fila.id;
  });
  return obtener(id);
}

/** Reemplaza los datos del alimento. Puede moverse a otra lista de ingredientes con "lista_id". */
export async function actualizar(id, datos) {
  const a = validar(datos);
  await withTransaction(async (db) => {
    const actual = await obtener(id, db);
    const listaId = datos.lista_id ?? actual.lista_id;
    if (listaId !== actual.lista_id) await listas.exigirTipo(listaId, 'ingredientes', db);
    await conCodigoUnico(() => db.query(
      `UPDATE ingredientes SET lista_id = $2, codigo = $3, nombre = $4, fuente = $5, porcion_g = $6,
              nutrientes = $7, actualizado_en = now()
       WHERE id = $1`,
      [id, listaId, a.codigo, a.nombre, a.fuente, a.porcion_g, JSON.stringify(a.nutrientes)],
    ), a.codigo);
    await listas.marcarActualizadas([actual.lista_id, listaId], db);
  });
  return obtener(id);
}

/** Elimina uno o varios ingredientes. @returns {{ eliminados }} */
export async function eliminar(ids) {
  return withTransaction(async (db) => {
    const { rows } = await db.query('DELETE FROM ingredientes WHERE id = ANY($1::int[]) RETURNING lista_id', [ids]);
    if (!rows.length) throw new HttpError(404, ids.length === 1 ? 'Ingrediente no encontrado' : 'Ninguno de los ingredientes existe');
    await listas.marcarActualizadas(rows.map((r) => r.lista_id), db);
    return { eliminados: rows.length };
  });
}
