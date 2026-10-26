// Tipos de importación soportados: qué archivo aceptan, si van a una lista y si permiten "reemplazar".
// Para agregar un tipo nuevo: registrarlo aquí y en el CHECK importaciones_tipo_check (migración).
import path from 'node:path';
import { HttpError } from '../utils/HttpError.js';
import { esPdf } from '../formatos/recetas-pdf.js';

const EXCEL = { extensiones: ['.xlsx', '.xls', '.csv'], descripcion: 'Excel (.xlsx, .xls) o CSV' };
const PDF = { extensiones: ['.pdf'], descripcion: 'PDF' };

export const TIPOS_IMPORTACION = {
  ingredientes: { etiqueta: 'Ingredientes (Excel)', archivo: EXCEL, tipoLista: 'ingredientes', reemplazo: true },
  recetas: { etiqueta: 'Recetas (Excel)', archivo: EXCEL, tipoLista: null, reemplazo: false },
  recetas_pdf: { etiqueta: 'Recetas (PDF)', archivo: PDF, tipoLista: 'recetas', reemplazo: true },
};

export const EXTENSIONES_PERMITIDAS = [
  ...new Set(Object.values(TIPOS_IMPORTACION).flatMap((t) => t.archivo.extensiones)),
];

export function configTipo(tipo) {
  const config = TIPOS_IMPORTACION[tipo];
  if (!config) throw new HttpError(400, `"tipo" debe ser uno de: ${Object.keys(TIPOS_IMPORTACION).join(', ')}`);
  return config;
}

export const tieneListas = (tipo) => Boolean(TIPOS_IMPORTACION[tipo]?.tipoLista);
export const soportaReemplazo = (tipo) => Boolean(TIPOS_IMPORTACION[tipo]?.reemplazo);

// Firmas de archivo: evitan procesar algo que solo tiene la extensión cambiada
const esZip = (b) => b?.length > 3 && b[0] === 0x50 && b[1] === 0x4b; // .xlsx es un ZIP

/** Verifica extensión y contenido del archivo para el tipo de importación. */
export function validarArchivo(tipo, nombreArchivo, buffer) {
  const { archivo, etiqueta } = configTipo(tipo);
  const ext = path.extname(nombreArchivo ?? '').toLowerCase();
  if (!archivo.extensiones.includes(ext)) {
    throw new HttpError(400, `Para "${etiqueta}" el archivo debe ser ${archivo.descripcion} (recibido: ${ext || 'sin extensión'})`);
  }
  const contenidoValido = ext === '.pdf' ? esPdf(buffer) : ext === '.xlsx' ? esZip(buffer) : true;
  if (!contenidoValido) throw new HttpError(400, `El contenido del archivo no corresponde a un ${ext}`);
}

export const describirTipos = () =>
  Object.fromEntries(Object.entries(TIPOS_IMPORTACION).map(([id, t]) => [id, {
    etiqueta: t.etiqueta,
    extensiones: t.archivo.extensiones,
    usa_listas: Boolean(t.tipoLista),
    tipo_lista: t.tipoLista,
    permite_reemplazar: t.reemplazo,
  }]));
