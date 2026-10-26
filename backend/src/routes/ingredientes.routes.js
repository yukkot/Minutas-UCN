import { Router } from 'express';
import * as ctrl from '../controllers/ingredientes.controller.js';

const router = Router();
router.get('/', ctrl.listar);                    // ?lista_id=&q=&pagina=&por_pagina=
router.post('/', ctrl.crear);                    // { lista_id, codigo, nombre, fuente, porcion_g, nutrientes }
router.get('/nutrientes', ctrl.nutrientes);
router.post('/eliminar', ctrl.eliminarVarios);   // { ids: [...] }
router.get('/:id', ctrl.obtener);
router.put('/:id', ctrl.actualizar);             // mismo cuerpo que crear; lista_id opcional (mover)
router.delete('/:id', ctrl.eliminar);
export default router;
