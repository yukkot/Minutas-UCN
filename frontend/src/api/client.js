// Cliente HTTP único para hablar con el backend.
const BASE = import.meta.env.VITE_API_URL ?? '/api';

async function request(path, { method = 'GET', body, form, params } = {}) {
  const opciones = { method, headers: {} };
  if (form) {
    opciones.body = form;
  } else if (body !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(body);
  }

  const res = await fetch(BASE + path + queryString(params), opciones);
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error ?? `Error ${res.status}`);
    error.status = res.status;
    error.details = data.details;
    throw error;
  }
  return data;
}

/** { a: 1, b: null } -> "?a=1" (omite vacíos) */
function queryString(params = {}) {
  const limpios = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return limpios.length ? `?${new URLSearchParams(limpios)}` : '';
}

function formulario(archivo, campos = {}) {
  const form = new FormData();
  form.append('archivo', archivo);
  Object.entries(campos)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .forEach(([k, v]) => form.append(k, v));
  return form;
}

const ESTADOS_ACTIVOS = ['pendiente', 'procesando'];
export const estaActiva = (importacion) => ESTADOS_ACTIVOS.includes(importacion?.estado);

export const api = {
  importaciones: {
    listar: (params) => request('/importaciones', { params }),
    obtener: (id) => request(`/importaciones/${id}`),
    formatos: () => request('/importaciones/formatos'),
    previsualizar: (archivo, tipo) =>
      request('/importaciones/preview', { method: 'POST', form: formulario(archivo, { tipo }) }),
    /** Encola el archivo. destino: { lista_id, modo } o { lista_nombre }. Responde 202 con el trabajo. */
    importar: (archivo, tipo, destino = {}) =>
      request('/importaciones', { method: 'POST', form: formulario(archivo, { tipo, ...destino }) }),
    reintentar: (id) => request(`/importaciones/${id}/reintentar`, { method: 'POST' }),
    cancelar: (id) => request(`/importaciones/${id}/cancelar`, { method: 'POST' }),
    eliminar: (id) => request(`/importaciones/${id}`, { method: 'DELETE' }),
    limpiarHistorial: () => request('/importaciones/limpiar', { method: 'POST' }),
  },
  listas: {
    listar: (tipo) => request('/listas', { params: { tipo } }), // sin tipo: todas
    crear: (datos) => request('/listas', { method: 'POST', body: datos }),
    actualizar: (id, datos) => request(`/listas/${id}`, { method: 'PATCH', body: datos }),
    eliminar: (id) => request(`/listas/${id}`, { method: 'DELETE' }),
  },
  ingredientes: {
    /** { lista_id, q, pagina, por_pagina } -> { total, pagina, por_pagina, items } */
    listar: (params) => request('/ingredientes', { params }),
    nutrientes: () => request('/ingredientes/nutrientes'),
    obtener: (id) => request(`/ingredientes/${id}`),
    crear: (datos) => request('/ingredientes', { method: 'POST', body: datos }),
    actualizar: (id, datos) => request(`/ingredientes/${id}`, { method: 'PUT', body: datos }),
    eliminar: (id) => request(`/ingredientes/${id}`, { method: 'DELETE' }),
    eliminarVarios: (ids) => request('/ingredientes/eliminar', { method: 'POST', body: { ids } }),
  },
  recetas: {
    /** Sin "pagina": arreglo con todas. Con { lista_id, q, pagina, por_pagina }: { total, items } */
    listar: (params = {}) => request('/recetas', { params }),
    obtener: (id) => request(`/recetas/${id}`),
    crear: (datos) => request('/recetas', { method: 'POST', body: datos }),
    actualizar: (id, datos) => request(`/recetas/${id}`, { method: 'PUT', body: datos }),
    eliminar: (id) => request(`/recetas/${id}`, { method: 'DELETE' }),
    eliminarVarios: (ids) => request('/recetas/eliminar', { method: 'POST', body: { ids } }),
  },
  menus: {
    listar: () => request('/menus'),
    obtener: (id) => request(`/menus/${id}`),
    crear: (datos) => request('/menus', { method: 'POST', body: datos }),
    actualizar: (id, datos) => request(`/menus/${id}`, { method: 'PUT', body: datos }),
    eliminar: (id) => request(`/menus/${id}`, { method: 'DELETE' }),
    /** reglas: [{ categoria_id, veces, limite, periodo }] */
    guardarReglas: (id, reglas) => request(`/menus/${id}/reglas`, { method: 'PUT', body: { reglas } }),
  },
  fase3: {
    /** Lista liviana de alimentos de la tabla de composición: [{ id, codigo, nombre, fuente }] */
    alimentos: () => request('/fase3/alimentos'),
    /** Ingredientes de las recetas con su alimento y gramos: { receta_id: [linea] } */
    detalle: (ids) => request('/fase3/recetas', { params: { ids: ids.join(',') } }),
    /** Une un producto con un alimento y/o guarda el peso de una unidad */
    unir: (datos) => request('/fase3/productos', { method: 'PUT', body: datos }),
  },
  categorias: {
    listar: () => request('/categorias'),
    /** -> { categorias: { receta_id: [id] }, corregidas, evitar: { receta_id: [palabra] } } */
    asignaciones: (evitar) => request('/categorias/asignaciones', { params: { evitar } }),
    crear: (datos) => request('/categorias', { method: 'POST', body: datos }),
    actualizar: (id, datos) => request(`/categorias/${id}`, { method: 'PUT', body: datos }),
    eliminar: (id) => request(`/categorias/${id}`, { method: 'DELETE' }),
    /** incluida: true (está), false (no está) o null (según palabras clave) */
    corregir: (id, recetaId, incluida) =>
      request(`/categorias/${id}/correccion`, { method: 'PUT', body: { receta_id: recetaId, incluida } }),
  },
};
