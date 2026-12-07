import * as service from '../services/categorias.service.js';

export async function listar(req, res) {
  res.json(await service.listar());
}

export async function asignaciones(req, res) {
  res.json(await service.asignaciones({ evitar: req.query.evitar }));
}

export async function crear(req, res) {
  res.status(201).json(await service.crear(req.body ?? {}));
}

export async function actualizar(req, res) {
  res.json(await service.actualizar(Number(req.params.id), req.body ?? {}));
}

export async function eliminar(req, res) {
  await service.eliminar(Number(req.params.id));
  res.status(204).end();
}

/** Body: { receta_id, incluida: true | false | null } */
export async function corregir(req, res) {
  await service.corregir(Number(req.body?.receta_id), Number(req.params.id), req.body?.incluida ?? null);
  res.status(204).end();
}
