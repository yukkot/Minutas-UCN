import { Router } from 'express';
import * as ctrl from '../controllers/fase3.controller.js';

const router = Router();
router.get('/alimentos', ctrl.alimentos);
router.get('/recetas', ctrl.detalle);
router.put('/productos', ctrl.unir);
export default router;
