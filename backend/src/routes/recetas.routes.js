import { Router } from 'express';
import * as ctrl from '../controllers/recetas.controller.js';

const router = Router();
router.get('/', ctrl.listar);                   // ?lista_id=&q=  (+ &pagina=&por_pagina= para paginar)
router.post('/', ctrl.crear);                   // { lista_id?, codigo, nombre, tipo?, porcion_*, ingredientes: [...] }
router.post('/eliminar', ctrl.eliminarVarios);  // { ids: [...] }
router.get('/:id', ctrl.obtener);               // receta con sus ingredientes
router.put('/:id', ctrl.actualizar);            // reemplaza datos e ingredientes
router.delete('/:id', ctrl.eliminar);
export default router;
