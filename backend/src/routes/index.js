import { Router } from 'express';
import { query } from '../db/pool.js';
import importacionesRoutes from './importaciones.routes.js';
import listasRoutes from './listas.routes.js';
import ingredientesRoutes from './ingredientes.routes.js';
import recetasRoutes from './recetas.routes.js';
import menusRoutes from './menus.routes.js';
import categoriasRoutes from './categorias.routes.js';
import fase3Routes from './fase3.routes.js';

const router = Router();

router.get('/health', async (req, res) => {
  await query('SELECT 1');
  res.json({ ok: true });
});

router.use('/importaciones', importacionesRoutes);
router.use('/listas', listasRoutes);
router.use('/ingredientes', ingredientesRoutes);
router.use('/recetas', recetasRoutes);
router.use('/menus', menusRoutes);
router.use('/categorias', categoriasRoutes);
router.use('/fase3', fase3Routes);

export default router;
