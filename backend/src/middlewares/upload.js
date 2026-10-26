import multer from 'multer';
import path from 'node:path';
import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';
import { EXTENSIONES_PERMITIDAS as EXTENSIONES } from '../services/tipos-importacion.js';

// En memoria: el archivo se guarda en la BD (cola de importaciones), no en el disco del servidor.
// La validación fina (extensión según el tipo y contenido real) se hace en tipos-importacion.js.
export const uploadArchivo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (EXTENSIONES.includes(ext)) cb(null, true);
    else cb(new HttpError(400, `Formato no permitido (${ext}). Usa ${EXTENSIONES.join(', ')}`));
  },
}).single('archivo');
