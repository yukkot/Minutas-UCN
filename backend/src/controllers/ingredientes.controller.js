import * as service from '../services/ingredientes.service.js';
import { NUTRIENTES } from '../formatos/alimentos.js';
import { aId, aIds, aTexto } from '../utils/params.js';

export async function listar(req, res) {
  res.json(await service.listar({
    listaId: aId(req.query.lista_id, 'lista_id', { opcional: true }),
    q: aTexto(req.query.q),
    pagina: req.query.pagina,
    porPagina: req.query.por_pagina,
  }));
}

/** Catálogo de nutrientes (clave, etiqueta, unidad, obligatorio) en el orden del Excel. */
export function nutrientes(req, res) {
  res.json(NUTRIENTES);
}

export async function obtener(req, res) {
  res.json(await service.obtener(aId(req.params.id)));
}

export async function crear(req, res) {
  const datos = req.body ?? {};
  res.status(201).json(await service.crear({ ...datos, lista_id: aId(datos.lista_id, 'lista_id', { opcional: true }) }));
}

export async function actualizar(req, res) {
  const datos = req.body ?? {};
  res.json(await service.actualizar(aId(req.params.id), {
    ...datos,
    lista_id: aId(datos.lista_id, 'lista_id', { opcional: true }) ?? undefined,
  }));
}

export async function eliminar(req, res) {
  await service.eliminar([aId(req.params.id)]);
  res.status(204).end();
}

export async function eliminarVarios(req, res) {
  res.json(await service.eliminar(aIds(req.body?.ids)));
}
