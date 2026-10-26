import * as service from '../services/recetas.service.js';
import { aId, aIds, aTexto } from '../utils/params.js';

export async function listar(req, res) {
  res.json(await service.listar({
    listaId: aId(req.query.lista_id, 'lista_id', { opcional: true }),
    q: aTexto(req.query.q),
    pagina: req.query.pagina,
    porPagina: req.query.por_pagina,
  }));
}

export async function obtener(req, res) {
  res.json(await service.obtener(aId(req.params.id)));
}

// lista_id: número = esa lista; null o vacío = sin lista
const listaDe = (datos) => aId(datos.lista_id, 'lista_id', { opcional: true });

export async function crear(req, res) {
  const datos = req.body ?? {};
  res.status(201).json(await service.crear({ ...datos, lista_id: listaDe(datos) }));
}

export async function actualizar(req, res) {
  const datos = req.body ?? {};
  res.json(await service.actualizar(aId(req.params.id), {
    ...datos,
    lista_id: 'lista_id' in datos ? listaDe(datos) : undefined, // si no viene, se mantiene la lista actual
  }));
}

export async function eliminar(req, res) {
  await service.eliminar([aId(req.params.id)]);
  res.status(204).end();
}

export async function eliminarVarios(req, res) {
  res.json(await service.eliminar(aIds(req.body?.ids)));
}
