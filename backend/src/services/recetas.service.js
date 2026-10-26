import { query, withTransaction } from '../db/pool.js';
import { HttpError } from '../utils/HttpError.js';
import * as listas from './listas.service.js';

const MAX_POR_PAGINA = 500;

/**
 * Lista recetas. Busca por nombre, código, tipo, atributos o nombre de un ingrediente.
 * Sin "pagina" devuelve un arreglo con todas (lo usa el menú semanal);
 * con "pagina" devuelve { total, pagina, por_pagina, items }.
 */
export async function listar({ listaId = null, q = null, pagina, porPagina = 50 } = {}) {
  const where = `($1::int IS NULL OR r.lista_id = $1)
    AND ($2::text IS NULL
         OR r.nombre ILIKE '%' || $2 || '%'
         OR r.codigo ILIKE $2 || '%'
         OR r.tipo ILIKE '%' || $2 || '%'
         OR r.atributos::text ILIKE '%' || $2 || '%'
         OR EXISTS (SELECT 1 FROM receta_ingredientes ri
                    WHERE ri.receta_id = r.id AND ri.producto_nombre ILIKE '%' || $2 || '%'))`;
  const select = `
    SELECT r.id, r.lista_id, l.nombre AS lista_nombre, r.codigo, r.nombre, r.tipo,
           r.porcion_cantidad, r.porcion_unidad, r.medida_casera, r.sin_receta, r.pagina, r.atributos,
           (SELECT count(*)::int FROM receta_ingredientes ri WHERE ri.receta_id = r.id) AS total_ingredientes
    FROM recetas r LEFT JOIN listas l ON l.id = r.lista_id
    WHERE ${where}
    ORDER BY r.nombre, r.id`;
  const params = [listaId, q || null];

  if (pagina === undefined || pagina === null || pagina === '') {
    const { rows } = await query(select, params);
    return rows;
  }

  const por = Math.min(Math.max(Number(porPagina) || 50, 1), MAX_POR_PAGINA);
  const pag = Math.max(Number(pagina) || 1, 1);
  const [{ rows: [{ total }] }, { rows: items }] = await Promise.all([
    query(`SELECT count(*)::int AS total FROM recetas r WHERE ${where}`, params),
    query(`${select} LIMIT $3 OFFSET $4`, [...params, por, (pag - 1) * por]),
  ]);
  return { total, pagina: pag, por_pagina: por, items };
}

/** Receta con sus ingredientes en el orden del PDF. */
export async function obtener(id) {
  const { rows: [receta] } = await query(
    `SELECT r.*, l.nombre AS lista_nombre FROM recetas r LEFT JOIN listas l ON l.id = r.lista_id WHERE r.id = $1`,
    [id],
  );
  if (!receta) throw new HttpError(404, 'Receta no encontrada');
  const { rows: ingredientes } = await query(
    'SELECT * FROM receta_ingredientes WHERE receta_id = $1 ORDER BY orden',
    [id],
  );
  return { ...receta, ingredientes };
}

// ---------------------------------------------------------------------------
// Crear / editar / eliminar
// ---------------------------------------------------------------------------

const MAX_INGREDIENTES = 200;
const PCT = ['ganancia_coccion_pct', 'aprovechamiento_coccion_pct', 'perdida_limpieza_pct',
  'aprovechamiento_limpieza_pct', 'perdida_descongelacion_pct'];

const texto = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());
function numero(v, etiqueta, errores, { obligatorio = false } = {}) {
  if (v === undefined || v === null || String(v).trim() === '') {
    if (obligatorio) errores.push(`${etiqueta} es obligatorio`);
    return null;
  }
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) { errores.push(`${etiqueta}: debe ser un número mayor o igual a 0`); return null; }
  return n;
}

/** Valida la receta y sus ingredientes. Devuelve los datos limpios o lanza 400 con la lista de errores. */
function validar(datos, listaId) {
  const errores = [];
  const receta = {
    codigo: texto(datos.codigo),
    nombre: texto(datos.nombre),
    tipo: texto(datos.tipo)?.toLowerCase() ?? null,
    porcion_cantidad: numero(datos.porcion_cantidad, 'Cantidad por persona', errores),
    porcion_unidad: texto(datos.porcion_unidad)?.toUpperCase() ?? null,
    medida_casera: texto(datos.medida_casera),
  };
  if (!receta.nombre) errores.push('El nombre es obligatorio');
  if (listaId && !receta.codigo) errores.push('El código es obligatorio en recetas que pertenecen a una lista');

  const lineas = datos.ingredientes ?? [];
  if (!Array.isArray(lineas)) errores.push('"ingredientes" debe ser un arreglo');
  else if (lineas.length > MAX_INGREDIENTES) errores.push(`Máximo ${MAX_INGREDIENTES} ingredientes por receta`);

  const ingredientes = (Array.isArray(lineas) ? lineas : []).map((l, i) => {
    const n = `Ingrediente ${i + 1}`;
    const ing = {
      orden: i + 1,
      producto_codigo: texto(l.producto_codigo),
      producto_nombre: texto(l.producto_nombre),
      cantidad: numero(l.cantidad, `${n}: cantidad`, errores, { obligatorio: true }),
      unidad: texto(l.unidad)?.toUpperCase() ?? null,
      tiempo_descongelacion: texto(l.tiempo_descongelacion),
    };
    if (!ing.producto_nombre) errores.push(`${n}: el producto es obligatorio`);
    if (!ing.unidad) errores.push(`${n}: la unidad es obligatoria`);
    for (const campo of PCT) ing[campo] = numero(l[campo], `${n}: ${campo}`, errores);
    // Si no se indica, la cantidad requerida es igual a la cantidad
    ing.cantidad_requerida = numero(l.cantidad_requerida, `${n}: cantidad requerida`, errores) ?? ing.cantidad;
    ing.unidad_requerida = texto(l.unidad_requerida)?.toUpperCase() ?? ing.unidad;
    return ing;
  });

  if (errores.length) throw new HttpError(400, 'Revisa los datos de la receta', { errores });
  receta.sin_receta = ingredientes.length === 0 && Boolean(datos.sin_receta);
  return { receta, ingredientes };
}

async function conClaveUnica(fn, receta, listaId) {
  try {
    return await fn();
  } catch (err) {
    if (err.code === '23505') {
      throw new HttpError(409, listaId
        ? `Ya existe una receta con el código ${receta.codigo} en esa lista`
        : `Ya existe una receta sin lista llamada "${receta.nombre}"`);
    }
    throw err;
  }
}

async function guardarIngredientes(db, recetaId, ingredientes) {
  await db.query('DELETE FROM receta_ingredientes WHERE receta_id = $1', [recetaId]);
  if (!ingredientes.length) return;
  await db.query(
    `INSERT INTO receta_ingredientes (receta_id, orden, producto_codigo, producto_nombre, cantidad, unidad,
       ganancia_coccion_pct, aprovechamiento_coccion_pct, perdida_limpieza_pct, aprovechamiento_limpieza_pct,
       perdida_descongelacion_pct, tiempo_descongelacion, cantidad_requerida, unidad_requerida)
     SELECT $1, x.orden, x.producto_codigo, x.producto_nombre, x.cantidad, x.unidad,
       x.ganancia_coccion_pct, x.aprovechamiento_coccion_pct, x.perdida_limpieza_pct, x.aprovechamiento_limpieza_pct,
       x.perdida_descongelacion_pct, x.tiempo_descongelacion, x.cantidad_requerida, x.unidad_requerida
     FROM jsonb_to_recordset($2::jsonb) AS x(orden smallint, producto_codigo text, producto_nombre text,
       cantidad numeric, unidad text, ganancia_coccion_pct numeric, aprovechamiento_coccion_pct numeric,
       perdida_limpieza_pct numeric, aprovechamiento_limpieza_pct numeric, perdida_descongelacion_pct numeric,
       tiempo_descongelacion text, cantidad_requerida numeric, unidad_requerida text)`,
    [recetaId, JSON.stringify(ingredientes)],
  );
}

/** Crea una receta (en una lista de recetas o sin lista) con sus ingredientes. */
export async function crear(datos) {
  const listaId = datos.lista_id ?? null;
  const { receta, ingredientes } = validar(datos, listaId);
  const id = await withTransaction(async (db) => {
    if (listaId) await listas.exigirTipo(listaId, 'recetas', db);
    const { rows: [fila] } = await conClaveUnica(() => db.query(
      `INSERT INTO recetas (lista_id, codigo, nombre, tipo, porcion_cantidad, porcion_unidad, medida_casera, sin_receta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [listaId, receta.codigo, receta.nombre, receta.tipo, receta.porcion_cantidad, receta.porcion_unidad,
        receta.medida_casera, receta.sin_receta],
    ), receta, listaId);
    await guardarIngredientes(db, fila.id, ingredientes);
    await listas.marcarActualizadas([listaId], db);
    return fila.id;
  });
  return obtener(id);
}

/**
 * Reemplaza los datos de la receta y su lista completa de ingredientes.
 * "lista_id" permite moverla a otra lista de recetas (o null = sin lista).
 * Los atributos que vinieron de un Excel (ej. calorías) se conservan.
 */
export async function actualizar(id, datos) {
  await withTransaction(async (db) => {
    const { rows: [actual] } = await db.query('SELECT lista_id FROM recetas WHERE id = $1 FOR UPDATE', [id]);
    if (!actual) throw new HttpError(404, 'Receta no encontrada');
    const listaId = datos.lista_id === undefined ? actual.lista_id : datos.lista_id;
    const { receta, ingredientes } = validar(datos, listaId);
    if (listaId && listaId !== actual.lista_id) await listas.exigirTipo(listaId, 'recetas', db);
    await conClaveUnica(() => db.query(
      `UPDATE recetas SET lista_id = $2, codigo = $3, nombre = $4, tipo = $5, porcion_cantidad = $6,
              porcion_unidad = $7, medida_casera = $8, sin_receta = $9, actualizado_en = now()
       WHERE id = $1`,
      [id, listaId, receta.codigo, receta.nombre, receta.tipo, receta.porcion_cantidad, receta.porcion_unidad,
        receta.medida_casera, receta.sin_receta],
    ), receta, listaId);
    await guardarIngredientes(db, id, ingredientes);
    await listas.marcarActualizadas([actual.lista_id, listaId], db);
  });
  return obtener(id);
}

/** Elimina una o varias recetas (también se quitan de los menús donde estaban). @returns {{ eliminados }} */
export async function eliminar(ids) {
  return withTransaction(async (db) => {
    const { rows } = await db.query('DELETE FROM recetas WHERE id = ANY($1::int[]) RETURNING lista_id', [ids]);
    if (!rows.length) throw new HttpError(404, ids.length === 1 ? 'Receta no encontrada' : 'Ninguna de las recetas existe');
    await listas.marcarActualizadas(rows.map((r) => r.lista_id), db);
    return { eliminados: rows.length };
  });
}
