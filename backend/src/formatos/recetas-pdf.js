// Lector del PDF de recetas exportado por el sistema de producción (reporte "Receta").
//
// Estructura de cada página (una receta por página; si una receta no cabe, sigue en la próxima):
//   Plato:  01.01.01.0000VACUNO GANSO ASADO   Cant. por persona 0,15000 KG   Medida Casera
//   Producto | Cantidad UN | Ganancia Cocción (%) | Aprob. Cocción (%) | Pérdida de Limpieza (%) |
//   Aprob. Limpieza (%) | Pérdida por descongelación (%) | Tiempo | Cantidad req.
//   1.01.01.015.00 Vacuno Ganso (V) KG   0,18000 KG   0,00   100,00   0,00   100,00   0,00 00:00   0,18000 KG
//
// El trabajo se divide en dos partes para poder probarlas por separado:
//   1. extraerLineas(): lee el PDF con pdfjs y reconstruye las líneas de texto de cada página.
//   2. parsearPaginas(): interpreta esas líneas (no depende del PDF).
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { HttpError } from '../utils/HttpError.js';

export const FORMATO_RECETAS_PDF = {
  id: 'recetas-pdf',
  version: 1,
  descripcion: 'PDF de recetas del sistema de producción (una receta por página)',
};
const ID_FORMATO = `${FORMATO_RECETAS_PDF.id}@${FORMATO_RECETAS_PDF.version}`;

// ---------------------------------------------------------------------------
// Patrones
// ---------------------------------------------------------------------------

// Número con coma decimal y miles opcionales: 0,18000 | 100,00 | 1.234,5 | 00
const NUM = String.raw`-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?`;
const UNIDAD = String.raw`\S+`;
const COD_PLATO = String.raw`\d{2}(?:\.\d{2}){2}\.\d{4}`;          // 01.01.01.0000
const COD_PRODUCTO = String.raw`\d+\.\d{2}\.\d{2}\.\d{3}\.\d{2}`;   // 1.01.01.015.00

const RE_PLATO = new RegExp(
  String.raw`^Plato:\s*(${COD_PLATO})\s*(.*?)\s+Cant\. por persona\s*(${NUM})?\s*(${UNIDAD})?\s+Medida Casera\s*(.*)$`,
);
const RE_PLATO_SIMPLE = new RegExp(String.raw`^Plato:\s*(${COD_PLATO})\s*(.*)$`);
const RE_INGREDIENTE = new RegExp(
  String.raw`^(${COD_PRODUCTO})\s+(.+?)\s+(${NUM})\s+(${UNIDAD})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})`
  + String.raw`(?:\s*(\d{1,3}:\d{2}))?\s+(${NUM})\s+(${UNIDAD})$`,
);
const RE_PARECE_INGREDIENTE = new RegExp(String.raw`^${COD_PRODUCTO}\s`);
const SIN_RECETA = 'El plato no tiene receta registrada';

/** "1.234,50" -> 1234.5 */
export function aNumero(texto) {
  if (texto === undefined || texto === null || texto === '') return null;
  const n = Number(String(texto).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Unidades equivalentes con un solo nombre */
const normalizarUnidad = (u) => {
  if (!u) return null;
  const mayus = u.toUpperCase();
  return { LT: 'L', LTS: 'L', KGS: 'KG' }[mayus] ?? mayus;
};

// ---------------------------------------------------------------------------
// 1. Extracción de líneas con pdfjs
// ---------------------------------------------------------------------------

/** Agrupa los fragmentos de texto de una página en líneas (por coordenada Y) ordenadas. */
function itemsALineas(items) {
  const filas = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4];
    const y = it.transform[5];
    let fila = filas.find((f) => Math.abs(f.y - y) < 2.5);
    if (!fila) { fila = { y, items: [] }; filas.push(fila); }
    fila.items.push({ x, ancho: it.width, texto: it.str });
  }
  filas.sort((a, b) => b.y - a.y); // de arriba hacia abajo
  return filas.map((f) => {
    f.items.sort((a, b) => a.x - b.x);
    let linea = '';
    let fin = null;
    for (const it of f.items) {
      // Fragmentos pegados (sin espacio visual) se unen; los separados llevan espacio
      if (fin !== null && it.x - fin > 1) linea += ' ';
      linea += it.texto;
      fin = it.x + it.ancho;
    }
    return linea.replace(/\s+/g, ' ').trim();
  });
}

/**
 * Lee las páginas del PDF y entrega sus líneas.
 * @param {Buffer} buffer
 * @param {{ maxPaginas?: number, alAvanzar?: (leidas: number, total: number) => Promise<void> }} opciones
 *   alAvanzar se llama después de cada página; si lanza un error (p. ej. cancelación) se detiene.
 * @returns {Promise<{ totalPaginas: number, paginas: string[][] }>}
 */
export async function extraerLineas(buffer, { maxPaginas = Infinity, alAvanzar } = {}) {
  if (!esPdf(buffer)) throw new HttpError(422, 'El archivo no es un PDF válido');
  let doc;
  try {
    doc = await getDocument({
      data: new Uint8Array(buffer), // copia: pdfjs se queda con el buffer que recibe
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: 0,
    }).promise;
  } catch (err) {
    throw new HttpError(422, `No se pudo abrir el PDF: ${err.message}`);
  }

  try {
    const totalPaginas = doc.numPages;
    const hasta = Math.min(totalPaginas, maxPaginas);
    const paginas = [];
    for (let n = 1; n <= hasta; n++) {
      const pagina = await doc.getPage(n);
      const { items } = await pagina.getTextContent();
      pagina.cleanup();
      paginas.push(itemsALineas(items));
      if (alAvanzar) await alAvanzar(n, totalPaginas);
    }
    return { totalPaginas, paginas };
  } finally {
    await doc.destroy();
  }
}

export const esPdf = (buffer) => buffer?.length > 4 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';

// ---------------------------------------------------------------------------
// 2. Interpretación de las líneas
// ---------------------------------------------------------------------------

function parsearIngrediente(m, orden) {
  return {
    orden,
    producto_codigo: m[1],
    producto_nombre: m[2].trim(),
    cantidad: aNumero(m[3]),
    unidad: normalizarUnidad(m[4]),
    ganancia_coccion_pct: aNumero(m[5]),
    aprovechamiento_coccion_pct: aNumero(m[6]),
    perdida_limpieza_pct: aNumero(m[7]),
    aprovechamiento_limpieza_pct: aNumero(m[8]),
    perdida_descongelacion_pct: aNumero(m[9]),
    tiempo_descongelacion: m[10] ?? null,
    cantidad_requerida: aNumero(m[11]),
    unidad_requerida: normalizarUnidad(m[12]),
  };
}

function parsearPlato(linea, pagina) {
  const m = RE_PLATO.exec(linea);
  if (m) {
    return {
      codigo: m[1],
      nombre: m[2].trim(),
      porcion_cantidad: aNumero(m[3]),
      porcion_unidad: normalizarUnidad(m[4]),
      medida_casera: m[5].trim() || null,
      pagina,
    };
  }
  const s = RE_PLATO_SIMPLE.exec(linea); // por si cambia el resto del encabezado
  if (s) return { codigo: s[1], nombre: s[2].trim(), porcion_cantidad: null, porcion_unidad: null, medida_casera: null, pagina };
  return null;
}

/**
 * Convierte las líneas de todas las páginas en recetas.
 * @param {string[][]} paginas  paginas[i] = líneas de la página i+1
 * @param {number} [paginaInicial=1]
 * @returns {{ filas, avisos, omitidas }}
 *   filas: [{ codigo, nombre, porcion_cantidad, porcion_unidad, medida_casera, sin_receta, pagina, ingredientes: [...] }]
 *   avisos: [{ fila: pagina, mensaje }]  (en este formato "fila" es el número de página)
 */
export function parsearPaginas(paginas, paginaInicial = 1) {
  const recetas = [];
  const avisos = [];
  let actual = null;

  paginas.forEach((lineas, i) => {
    const pagina = paginaInicial + i;
    for (const linea of lineas) {
      if (linea.startsWith('Plato:')) {
        const plato = parsearPlato(linea, pagina);
        if (!plato) {
          avisos.push({ fila: pagina, mensaje: `Encabezado de plato no reconocido: "${linea.slice(0, 120)}"` });
          actual = null;
          continue;
        }
        actual = { ...plato, sin_receta: false, ingredientes: [] };
        recetas.push(actual);
        continue;
      }
      if (linea.startsWith(SIN_RECETA)) {
        if (actual) actual.sin_receta = true;
        continue;
      }
      const m = RE_INGREDIENTE.exec(linea);
      if (m) {
        if (!actual) {
          avisos.push({ fila: pagina, mensaje: `Ingrediente sin plato asociado: "${linea.slice(0, 80)}"` });
          continue;
        }
        actual.ingredientes.push(parsearIngrediente(m, actual.ingredientes.length + 1));
        continue;
      }
      if (RE_PARECE_INGREDIENTE.test(linea)) {
        avisos.push({ fila: pagina, mensaje: `Línea de ingrediente no reconocida (se omite): "${linea.slice(0, 120)}"` });
      }
      // El resto (títulos, encabezados de tabla, fecha de emisión) se ignora
    }
  });

  // Validaciones por receta
  const filas = [];
  const paginaDeCodigo = new Map();
  let omitidas = 0;
  for (const r of recetas) {
    if (!r.nombre) {
      avisos.push({ fila: r.pagina, mensaje: `El plato ${r.codigo} no tiene nombre; se omite` });
      omitidas++;
      continue;
    }
    if (paginaDeCodigo.has(r.codigo)) {
      avisos.push({ fila: r.pagina, mensaje: `Plato ${r.codigo} repetido (ya aparece en la página ${paginaDeCodigo.get(r.codigo)}); se omite` });
      omitidas++;
      continue;
    }
    paginaDeCodigo.set(r.codigo, r.pagina);
    if (r.sin_receta) {
      avisos.push({ fila: r.pagina, mensaje: `"${r.nombre}" (${r.codigo}) no tiene receta registrada; se guarda sin ingredientes` });
    } else if (!r.ingredientes.length) {
      avisos.push({ fila: r.pagina, mensaje: `"${r.nombre}" (${r.codigo}) no tiene ingredientes reconocibles; se guarda sin ingredientes` });
    }
    filas.push(r);
  }
  return { filas, avisos, omitidas };
}

/**
 * Lee el PDF completo (o las primeras maxPaginas) y devuelve el mismo formato que los lectores de Excel.
 * @returns {Promise<{ hoja, formato, columnas, filas, avisos, omitidas, totalPaginas, paginasLeidas }>}
 */
export async function leerRecetasPdf(buffer, opciones = {}) {
  const { totalPaginas, paginas } = await extraerLineas(buffer, opciones);
  const { filas, avisos, omitidas } = parsearPaginas(paginas);
  if (!filas.length && paginas.length === totalPaginas) {
    throw new HttpError(422, 'No se encontró ninguna receta en el PDF. ¿Es el reporte "Receta" del sistema de producción?', {
      primeras_lineas: paginas[0]?.slice(0, 8) ?? [],
    });
  }
  return {
    hoja: `${totalPaginas} páginas`,
    formato: ID_FORMATO,
    columnas: ['codigo', 'nombre', 'porcion_cantidad', 'porcion_unidad', 'medida_casera', 'sin_receta', 'pagina', 'ingredientes'],
    filas,
    avisos,
    omitidas,
    totalPaginas,
    paginasLeidas: paginas.length,
  };
}
