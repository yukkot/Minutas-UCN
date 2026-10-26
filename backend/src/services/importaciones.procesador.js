// Procesamiento de un archivo ya encolado: leer, validar y guardar.
// Lo usa el worker (jobs/importaciones.worker.js); la API solo encola.
import { leerExcel } from './excel.service.js';
import { tieneFormato, leerSegunFormato } from '../formatos/index.js';
import { leerRecetasPdf } from '../formatos/recetas-pdf.js';
import { configTipo } from './tipos-importacion.js';
import { query, withTransaction } from '../db/pool.js';
import { HttpError } from '../utils/HttpError.js';
import { env } from '../config/env.js';

// Espacio de nombres para los advisory locks de listas (evita choques con otros locks)
const LOCK_LISTAS = 4501;
// Cada cuánto se escribe el avance en la BD como máximo (también es el "latido")
const INTERVALO_AVANCE_MS = 700;

/** Se lanza cuando el usuario cancela una importación en curso. */
export class ImportacionCancelada extends Error {
  constructor() { super('Importación cancelada por el usuario'); }
}

// ---------------------------------------------------------------------------
// Lectura. Todas devuelven { hoja, formato, columnas, filas, avisos, omitidas }
// ---------------------------------------------------------------------------

const COLUMNAS_NOMBRE = ['nombre', 'receta', 'plato', 'preparacion'];
const COLUMNAS_TIPO_RECETA = ['tipo', 'tiempo', 'categoria'];

function leerRecetasGenerico(buffer) {
  const { hoja, columnas, filas: crudas } = leerExcel(buffer);
  const colNombre = columnas.find((c) => COLUMNAS_NOMBRE.includes(c));
  if (!colNombre) {
    throw new HttpError(422, 'No se encontró una columna de nombre', { esperadas: COLUMNAS_NOMBRE, encontradas: columnas });
  }
  const colTipo = columnas.find((c) => COLUMNAS_TIPO_RECETA.includes(c));

  const filas = [];
  const avisos = [];
  const vistos = new Map();
  crudas.forEach((fila, i) => {
    const numFila = i + 2;
    const { [colNombre]: nombre, ...atributos } = fila;
    if (nombre === null || nombre === undefined) {
      avisos.push({ fila: numFila, mensaje: 'Fila sin nombre; fila omitida' });
      return;
    }
    const clave = String(nombre).trim();
    if (vistos.has(clave)) {
      avisos.push({ fila: numFila, mensaje: `Receta "${clave}" repetida (ya aparece en la fila ${vistos.get(clave)}); fila omitida` });
      return;
    }
    vistos.set(clave, numFila);
    const tipo = colTipo ? atributos[colTipo] : null;
    if (colTipo) delete atributos[colTipo];
    filas.push({ nombre: clave, tipo: tipo ? String(tipo).toLowerCase() : null, atributos });
  });
  return { hoja, formato: null, columnas, filas, avisos, omitidas: avisos.length };
}

/**
 * Lee el archivo según su tipo.
 * @param {{ maxPaginas?: number, alAvanzar?: Function }} opciones  solo aplican a PDF
 */
export async function leerArchivo(buffer, tipo, opciones = {}) {
  configTipo(tipo);
  let resultado;
  if (tipo === 'recetas_pdf') resultado = await leerRecetasPdf(buffer, opciones);
  else if (tieneFormato(tipo)) resultado = leerSegunFormato(tipo, buffer);
  else resultado = leerRecetasGenerico(buffer);

  const parcial = resultado.paginasLeidas !== undefined && resultado.paginasLeidas < resultado.totalPaginas;
  if (!resultado.filas.length && !parcial) {
    throw new HttpError(422, 'El archivo no tiene filas válidas para importar', {
      omitidas: resultado.omitidas,
      avisos: resultado.avisos.slice(0, 20),
    });
  }
  return resultado;
}

// ---------------------------------------------------------------------------
// Guardado por lotes. Devuelve la cantidad de registros escritos.
// ---------------------------------------------------------------------------

const GUARDAR_LOTE = {
  async ingredientes(db, trabajo, lote) {
    const { rowCount } = await db.query(
      `INSERT INTO ingredientes (lista_id, codigo, nombre, fuente, porcion_g, nutrientes, importacion_id)
       SELECT $1, x.codigo, x.nombre, x.fuente, x.porcion_g, x.nutrientes, $2
       FROM jsonb_to_recordset($3::jsonb)
         AS x(codigo int, nombre text, fuente text, porcion_g numeric, nutrientes jsonb)
       ON CONFLICT (lista_id, codigo) DO UPDATE
       SET nombre = EXCLUDED.nombre, fuente = EXCLUDED.fuente, porcion_g = EXCLUDED.porcion_g,
           nutrientes = EXCLUDED.nutrientes, importacion_id = EXCLUDED.importacion_id, actualizado_en = now()`,
      [trabajo.lista_id, trabajo.id, JSON.stringify(lote)],
    );
    return rowCount;
  },

  async recetas(db, trabajo, lote) {
    const { rowCount } = await db.query(
      `INSERT INTO recetas (nombre, tipo, atributos, importacion_id)
       SELECT x.nombre, x.tipo, x.atributos, $1
       FROM jsonb_to_recordset($2::jsonb) AS x(nombre text, tipo text, atributos jsonb)
       ON CONFLICT (nombre) WHERE lista_id IS NULL DO UPDATE
       SET tipo = EXCLUDED.tipo, atributos = EXCLUDED.atributos,
           importacion_id = EXCLUDED.importacion_id, actualizado_en = now()`,
      [trabajo.id, JSON.stringify(lote)],
    );
    return rowCount;
  },

  async recetas_pdf(db, trabajo, lote) {
    // 1. Recetas (upsert por código dentro de la lista)
    const { rows } = await db.query(
      `INSERT INTO recetas (lista_id, codigo, nombre, porcion_cantidad, porcion_unidad, medida_casera,
                            sin_receta, pagina, importacion_id)
       SELECT $1, x.codigo, x.nombre, x.porcion_cantidad, x.porcion_unidad, x.medida_casera,
              x.sin_receta, x.pagina, $2
       FROM jsonb_to_recordset($3::jsonb) AS x(codigo text, nombre text, porcion_cantidad numeric,
              porcion_unidad text, medida_casera text, sin_receta boolean, pagina int)
       ON CONFLICT (lista_id, codigo) DO UPDATE
       SET nombre = EXCLUDED.nombre, porcion_cantidad = EXCLUDED.porcion_cantidad,
           porcion_unidad = EXCLUDED.porcion_unidad, medida_casera = EXCLUDED.medida_casera,
           sin_receta = EXCLUDED.sin_receta, pagina = EXCLUDED.pagina,
           importacion_id = EXCLUDED.importacion_id, actualizado_en = now()
       RETURNING id, codigo`,
      [trabajo.lista_id, trabajo.id, JSON.stringify(lote.map(({ ingredientes, ...receta }) => receta))],
    );
    const idPorCodigo = new Map(rows.map((r) => [r.codigo, r.id]));

    // 2. Sus ingredientes: se reemplazan completos (la receta queda igual al PDF)
    await db.query('DELETE FROM receta_ingredientes WHERE receta_id = ANY($1::int[])', [rows.map((r) => r.id)]);
    const ingredientes = lote.flatMap((r) => r.ingredientes.map((i) => ({ receta_id: idPorCodigo.get(r.codigo), ...i })));
    if (ingredientes.length) {
      await db.query(
        `INSERT INTO receta_ingredientes (receta_id, orden, producto_codigo, producto_nombre, cantidad, unidad,
           ganancia_coccion_pct, aprovechamiento_coccion_pct, perdida_limpieza_pct, aprovechamiento_limpieza_pct,
           perdida_descongelacion_pct, tiempo_descongelacion, cantidad_requerida, unidad_requerida)
         SELECT x.receta_id, x.orden, x.producto_codigo, x.producto_nombre, x.cantidad, x.unidad,
           x.ganancia_coccion_pct, x.aprovechamiento_coccion_pct, x.perdida_limpieza_pct, x.aprovechamiento_limpieza_pct,
           x.perdida_descongelacion_pct, x.tiempo_descongelacion, x.cantidad_requerida, x.unidad_requerida
         FROM jsonb_to_recordset($1::jsonb) AS x(receta_id int, orden smallint, producto_codigo text,
           producto_nombre text, cantidad numeric, unidad text, ganancia_coccion_pct numeric,
           aprovechamiento_coccion_pct numeric, perdida_limpieza_pct numeric, aprovechamiento_limpieza_pct numeric,
           perdida_descongelacion_pct numeric, tiempo_descongelacion text, cantidad_requerida numeric,
           unidad_requerida text)`,
        [JSON.stringify(ingredientes)],
      );
    }
    return rows.length;
  },
};

/** En modo "reemplazar", borra de la lista lo que ya no viene en el archivo. */
const ELIMINAR_SOBRANTES = {
  async ingredientes(db, trabajo, filas) {
    const { rowCount } = await db.query(
      'DELETE FROM ingredientes WHERE lista_id = $1 AND NOT (codigo = ANY($2::int[]))',
      [trabajo.lista_id, filas.map((f) => f.codigo)],
    );
    return rowCount;
  },
  // Ojo: borrar una receta también la quita de los menús donde estaba asignada.
  async recetas_pdf(db, trabajo, filas) {
    const { rowCount } = await db.query(
      'DELETE FROM recetas WHERE lista_id = $1 AND NOT (codigo = ANY($2::text[]))',
      [trabajo.lista_id, filas.map((f) => f.codigo)],
    );
    return rowCount;
  },
};

/**
 * Escribe el avance como máximo cada INTERVALO_AVANCE_MS (salvo forzar) y de paso
 * revisa si el usuario pidió cancelar. Va fuera de la transacción para que el
 * frontend lo vea en tiempo real. Las claves de "campos" son siempre internas.
 */
function crearRegistroAvance(id) {
  let ultimo = 0;
  return async (campos, { forzar = false } = {}) => {
    const ahora = Date.now();
    if (!forzar && ahora - ultimo < INTERVALO_AVANCE_MS) return;
    ultimo = ahora;
    const claves = Object.keys(campos);
    const asignaciones = claves.map((k, i) => `${k} = $${i + 2}`).join(', ');
    const { rows: [fila] } = await query(
      `UPDATE importaciones SET ${asignaciones}${claves.length ? ',' : ''} latido_en = now()
       WHERE id = $1 RETURNING cancelacion_solicitada`,
      [id, ...claves.map((k) => campos[k])],
    );
    if (fila?.cancelacion_solicitada) throw new ImportacionCancelada();
  };
}

/**
 * Procesa un trabajo de importación en dos fases:
 *   1. "leyendo":   lee y valida el archivo (en un PDF grande es lo que más tarda)
 *   2. "guardando": guarda por lotes en UNA transacción; si algo falla o se cancela,
 *                   la lista queda exactamente como estaba.
 * @param {{ id, tipo, modo, lista_id, archivo }} trabajo
 */
export async function procesarImportacion(trabajo) {
  const config = configTipo(trabajo.tipo);
  if (config.tipoLista && !trabajo.lista_id) {
    throw new HttpError(409, 'La lista de destino fue eliminada antes de procesar el archivo');
  }
  const avance = crearRegistroAvance(trabajo.id);

  // ---- Fase 1: lectura
  await avance({ fase: 'leyendo', paginas_leidas: null, paginas_total: null }, { forzar: true });
  const { hoja, formato, columnas, filas, avisos, omitidas } = await leerArchivo(trabajo.archivo, trabajo.tipo, {
    alAvanzar: (leidas, total) => avance({ paginas_leidas: leidas, paginas_total: total }, { forzar: leidas === total }),
  });

  // ---- Fase 2: guardado
  await avance({
    fase: 'guardando', hoja, formato, columnas, total_filas: filas.length,
    omitidas, avisos: JSON.stringify(avisos), procesadas: 0,
  }, { forzar: true });

  return withTransaction(async (db) => {
    if (trabajo.lista_id) {
      // Una sola importación a la vez por lista (otros workers esperan aquí)
      await db.query('SELECT pg_advisory_xact_lock($1, $2)', [LOCK_LISTAS, trabajo.lista_id]);
      const { rowCount } = await db.query('SELECT 1 FROM listas WHERE id = $1 FOR KEY SHARE', [trabajo.lista_id]);
      if (!rowCount) throw new HttpError(409, 'La lista de destino fue eliminada antes de procesar el archivo');
    }

    let guardadas = 0;
    const tamano = env.worker.tamanoLote;
    for (let i = 0; i < filas.length; i += tamano) {
      guardadas += await GUARDAR_LOTE[trabajo.tipo](db, trabajo, filas.slice(i, i + tamano));
      const hechas = Math.min(i + tamano, filas.length);
      await avance({ procesadas: hechas }, { forzar: hechas === filas.length });
    }

    let eliminadas = 0;
    if (trabajo.modo === 'reemplazar') eliminadas = await ELIMINAR_SOBRANTES[trabajo.tipo](db, trabajo, filas);
    if (trabajo.lista_id) await db.query('UPDATE listas SET actualizado_en = now() WHERE id = $1', [trabajo.lista_id]);

    // El cambio de estado va en la misma transacción que los datos: o queda todo, o nada.
    await db.query(
      `UPDATE importaciones
       SET estado = 'completada', fase = NULL, procesadas = $2, guardadas = $3, eliminadas = $4, datos = $5,
           archivo = NULL, error = NULL, error_detalle = NULL, finalizado_en = now()
       WHERE id = $1`,
      [trabajo.id, filas.length, guardadas, eliminadas, JSON.stringify(filas)],
    );
    return { guardadas, eliminadas };
  });
}
