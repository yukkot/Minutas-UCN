// Lado API de las importaciones: valida la solicitud, ENCOLA el archivo y responde de inmediato.
// El procesamiento real ocurre en segundo plano (jobs/importaciones.worker.js).
import { describirFormatos } from '../formatos/index.js';
import { leerArchivo } from './importaciones.procesador.js';
import {
  configTipo, tieneListas, soportaReemplazo, validarArchivo, describirTipos,
} from './tipos-importacion.js';
import * as listas from './listas.service.js';
import { query, withTransaction } from '../db/pool.js';
import { HttpError } from '../utils/HttpError.js';

const MODOS = ['agregar', 'reemplazar'];
const MAX_AVISOS = 200;
const PAGINAS_VISTA_PREVIA = 20; // los PDF se previsualizan solo con sus primeras páginas

// Columnas que se devuelven (nunca el archivo binario; "datos" solo si se pide)
const COLUMNAS = `i.id, i.tipo, i.formato, i.modo, i.estado, i.fase, i.lista_id, l.nombre AS lista_nombre,
  i.nombre_archivo, i.hoja, i.paginas_total, i.paginas_leidas, i.total_filas, i.procesadas,
  i.guardadas, i.eliminadas, i.omitidas, jsonb_array_length(i.avisos) AS total_avisos,
  i.error, i.error_detalle, i.intentos, i.cancelacion_solicitada,
  (i.archivo IS NOT NULL) AS conserva_archivo,
  i.creado_en, i.iniciado_en, i.finalizado_en, now() AS servidor_ahora`;

/** Fila para mostrar en la vista previa (tabla plana). */
function filaVistaPrevia(tipo, fila) {
  if (tipo === 'recetas_pdf') {
    return {
      pagina: fila.pagina,
      codigo: fila.codigo,
      nombre: fila.nombre,
      porcion: fila.porcion_cantidad === null ? '' : `${String(fila.porcion_cantidad).replace('.', ',')} ${fila.porcion_unidad ?? ''}`,
      ingredientes: fila.sin_receta ? 'sin receta' : fila.ingredientes.length,
      primeros: fila.ingredientes.slice(0, 3).map((i) => i.producto_nombre).join(', '),
    };
  }
  const { nutrientes, atributos, ...resto } = fila;
  return { ...resto, ...nutrientes, ...atributos };
}

export const formatos = () => ({ ...describirFormatos(), tipos: describirTipos() });

/**
 * Lectura síncrona para la vista previa: no guarda nada.
 * En PDF solo lee las primeras páginas (el archivo completo se lee en segundo plano al importar).
 */
export async function previsualizar(buffer, tipo, nombreArchivo) {
  validarArchivo(tipo, nombreArchivo, buffer);
  const r = await leerArchivo(buffer, tipo, { maxPaginas: PAGINAS_VISTA_PREVIA });
  const parcial = r.paginasLeidas !== undefined && r.paginasLeidas < r.totalPaginas;
  if (!r.filas.length) {
    throw new HttpError(422, `No se encontraron recetas en las primeras ${r.paginasLeidas} páginas del PDF`, {
      avisos: r.avisos.slice(0, 20),
    });
  }
  return {
    hoja: r.hoja,
    formato: r.formato,
    columnas: r.columnas,
    total_filas: r.filas.length,
    omitidas: r.omitidas,
    filas: r.filas.slice(0, 10).map((f) => filaVistaPrevia(tipo, f)),
    avisos: r.avisos.slice(0, MAX_AVISOS),
    total_avisos: r.avisos.length,
    parcial,
    paginas_leidas: r.paginasLeidas ?? null,
    paginas_total: r.totalPaginas ?? null,
  };
}

/**
 * Registra la importación como trabajo pendiente y responde sin esperar el procesamiento.
 * Tipos con listas (ingredientes, recetas_pdf): van a una lista existente (listaId + modo)
 * o a una lista nueva (listaNombre).
 *   modo "reemplazar": la lista queda igual al archivo (se borra lo que no venga).
 *   modo "agregar":    se agregan y actualizan registros, sin borrar los demás.
 */
export async function encolar({ buffer, nombreArchivo, tipo, listaId, listaNombre, modo }) {
  const config = configTipo(tipo);
  validarArchivo(tipo, nombreArchivo, buffer);

  if (tieneListas(tipo)) {
    if (Boolean(listaId) === Boolean(listaNombre)) {
      throw new HttpError(400, 'Indica "lista_id" (lista existente) o "lista_nombre" (lista nueva), uno de los dos');
    }
    modo = listaNombre ? 'agregar' : (modo ?? 'reemplazar');
  } else {
    if (listaId || listaNombre) throw new HttpError(400, `Las importaciones de ${config.etiqueta} no usan listas`);
    modo = modo ?? 'agregar';
  }
  if (!MODOS.includes(modo)) throw new HttpError(400, `"modo" debe ser uno de: ${MODOS.join(', ')}`);
  if (modo === 'reemplazar' && !soportaReemplazo(tipo)) {
    throw new HttpError(400, `El modo "reemplazar" no está disponible para ${config.etiqueta}`);
  }

  const id = await withTransaction(async (db) => {
    let lista = null;
    if (listaNombre) lista = await listas.crear({ tipo: config.tipoLista, nombre: listaNombre }, db);
    else if (listaId) {
      lista = await listas.obtener(listaId, db);
      if (lista.tipo !== config.tipoLista) {
        throw new HttpError(400, `La lista "${lista.nombre}" es de ${lista.tipo}; elige una lista de ${config.tipoLista}`);
      }
    }

    const { rows: [imp] } = await db.query(
      `INSERT INTO importaciones (tipo, lista_id, modo, estado, nombre_archivo, archivo)
       VALUES ($1, $2, $3, 'pendiente', $4, $5) RETURNING id`,
      [tipo, lista?.id ?? null, modo, nombreArchivo, buffer],
    );
    return imp.id;
  });
  return obtener(id);
}

export async function listar({ listaId = null, tipo = null, limite = 50 } = {}) {
  if (tipo) configTipo(tipo);
  const { rows } = await query(
    `SELECT ${COLUMNAS} FROM importaciones i LEFT JOIN listas l ON l.id = i.lista_id
     WHERE ($1::int IS NULL OR i.lista_id = $1) AND ($2::text IS NULL OR i.tipo = $2)
     ORDER BY i.creado_en DESC LIMIT $3`,
    [listaId, tipo, Math.min(Math.max(Number(limite) || 50, 1), 200)],
  );
  return rows;
}

export async function obtener(id, { incluirDatos = false } = {}) {
  const { rows: [row] } = await query(
    `SELECT ${COLUMNAS}, i.avisos ${incluirDatos ? ', i.datos' : ''}
     FROM importaciones i LEFT JOIN listas l ON l.id = i.lista_id WHERE i.id = $1`,
    [id],
  );
  if (!row) throw new HttpError(404, 'Importación no encontrada');
  row.avisos = row.avisos.slice(0, MAX_AVISOS);
  return row;
}

/** Vuelve a encolar una importación fallida (solo si aún conserva su archivo y su lista existe). */
export async function reintentar(id) {
  const { rowCount } = await query(
    `UPDATE importaciones
     SET estado = 'pendiente', intentos = 0, error = NULL, error_detalle = NULL, procesadas = 0,
         fase = NULL, paginas_leidas = NULL, cancelacion_solicitada = false, finalizado_en = NULL
     WHERE id = $1 AND estado = 'fallida' AND archivo IS NOT NULL
       AND (tipo NOT IN ('ingredientes', 'recetas_pdf') OR lista_id IS NOT NULL)`,
    [id],
  );
  if (!rowCount) {
    throw new HttpError(409, 'Solo se pueden reintentar importaciones fallidas que conservan su archivo y cuya lista aún existe');
  }
  return obtener(id);
}

/**
 * Cancela una importación:
 *   - pendiente:  se cancela de inmediato.
 *   - procesando: se marca la solicitud; el worker la detiene en su siguiente aviso de avance
 *                 (menos de un segundo) y deshace lo que llevaba. Si justo estaba terminando,
 *                 puede alcanzar a completarse.
 */
export async function cancelar(id) {
  const { rowCount } = await query(
    `UPDATE importaciones
     SET estado = CASE WHEN estado = 'pendiente' THEN 'cancelada' ELSE estado END,
         cancelacion_solicitada = (estado = 'procesando'),
         archivo = CASE WHEN estado = 'pendiente' THEN NULL ELSE archivo END,
         error = CASE WHEN estado = 'pendiente' THEN 'Cancelada por el usuario' ELSE error END,
         finalizado_en = CASE WHEN estado = 'pendiente' THEN now() ELSE finalizado_en END
     WHERE id = $1 AND estado IN ('pendiente', 'procesando')`,
    [id],
  );
  if (!rowCount) throw new HttpError(409, 'Solo se pueden cancelar importaciones pendientes o en proceso');
  return obtener(id);
}

/** Borra una importación del historial (no sus datos importados). Las activas se deben cancelar primero. */
export async function eliminar(id) {
  const { rows: [fila] } = await query('SELECT estado FROM importaciones WHERE id = $1', [id]);
  if (!fila) throw new HttpError(404, 'Importación no encontrada');
  if (['pendiente', 'procesando'].includes(fila.estado)) {
    throw new HttpError(409, 'La importación está en curso: cancélala antes de borrarla del historial');
  }
  await query('DELETE FROM importaciones WHERE id = $1', [id]);
}

/** Borra del historial todas las importaciones terminadas. Los datos importados se conservan. */
export async function limpiarHistorial() {
  const { rowCount } = await query(
    "DELETE FROM importaciones WHERE estado IN ('completada', 'fallida', 'cancelada')",
  );
  return { eliminadas: rowCount };
}
