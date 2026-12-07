import { Router } from 'express';
import * as ctrl from '../controllers/categorias.controller.js';

const router = Router();
router.get('/', ctrl.listar);
router.get('/asignaciones', ctrl.asignaciones);
router.post('/', ctrl.crear);
router.put('/:id', ctrl.actualizar);
router.delete('/:id', ctrl.eliminar);
router.put('/:id/correccion', ctrl.corregir);
export default router;
