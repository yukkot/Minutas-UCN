import * as service from '../services/fase3.service.js';

export async function alimentos(req, res) {
  res.json(await service.alimentos());
}

/** ?ids=1,2,3 */
export async function detalle(req, res) {
  res.json(await service.detalle(String(req.query.ids ?? '').split(',').filter(Boolean)));
}

/** Body: { producto, ingrediente_id, gramos_unidad } */
export async function unir(req, res) {
  await service.unir(req.body ?? {});
  res.status(204).end();
}
