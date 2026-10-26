import { Router } from 'express';
import { uploadArchivo } from '../middlewares/upload.js';
import * as ctrl from '../controllers/importaciones.controller.js';

const router = Router();
router.get('/', ctrl.listar);                              // ?lista_id=&tipo=&limite=
router.get('/formatos', ctrl.formatos);                    // definición de cada formato
router.post('/preview', uploadArchivo, ctrl.previsualizar);  // lectura síncrona, no guarda
router.post('/', uploadArchivo, ctrl.importar);              // encola y responde 202
router.get('/:id', ctrl.obtener);                          // estado y avance (?datos=true incluye el JSON)
router.post('/:id/reintentar', ctrl.reintentar);
router.post('/:id/cancelar', ctrl.cancelar);
router.delete('/:id', ctrl.eliminar);                     // quita una del historial (no borra datos)
router.post('/limpiar', ctrl.limpiarHistorial);           // quita todas las terminadas del historial
export default router;
