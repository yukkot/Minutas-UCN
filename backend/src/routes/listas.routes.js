import { Router } from 'express';
import * as ctrl from '../controllers/listas.controller.js';

const router = Router();
router.get('/', ctrl.listar);          // ?tipo=ingredientes | recetas
router.post('/', ctrl.crear);          // { tipo: 'ingredientes' | 'recetas', nombre, descripcion? }
router.get('/:id', ctrl.obtener);
router.patch('/:id', ctrl.actualizar); // { nombre?, descripcion? }
router.delete('/:id', ctrl.eliminar);  // borra la lista y todo su contenido
export default router;
