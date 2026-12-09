import { query } from '../db/pool.js';
import { HttpError } from '../utils/HttpError.js';
import { listaPalabras, normalizar, patronPalabra } from '../utils/texto.js';
import { COMPONENTES } from './menus.service.js';

const TODOS_COMPONENTES = [...new Set(Object.values(COMPONENTES).flat())];
const vacio = (v) => v === undefined || v === null || v === '';

function validar(datos) {
  const nombre = String(datos.nombre ?? '').trim();
  if (!nombre) throw new HttpError(400, 'El nombre es obligatorio');
  const componentes = Array.isArray(datos.componentes) ? [...new Set(datos.componentes)] : [];
  if (!componentes.length) throw new HttpError(400, 'Elige al menos un componente');
  if (!componentes.every((c) => TODOS_COMPONENTES.includes(c))) throw new HttpError(400, 'Componente inválido');
  if (!['nombre', 'ingredientes', 'ambos'].includes(datos.buscar_en ?? 'nombre')) throw new HttpError(400, 'Dónde buscar es inválido');
  const veces = vacio(datos.veces) ? null : Number(datos.veces);
  if (veces !== null && !(Number.isInteger(veces) && veces >= 0)) throw new HttpError(400, 'Las veces deben ser un entero desde 0');
  const limite = vacio(datos.limite) ? null : datos.limite;
  if (limite !== null && !['min', 'max'].includes(limite)) throw new HttpError(400, 'El límite debe ser mín o máx');
  const periodo = datos.periodo ?? 'mes';
  if (!['semana', 'mes'].includes(periodo)) throw new HttpError(400, 'El período debe ser semana o mes');
  return [nombre, componentes, listaPalabras(datos.palabras), listaPalabras(datos.excluir),
    datos.buscar_en ?? 'nombre', veces, limite, periodo];
}

export async function listar() {
  const { rows } = await query('SELECT * FROM categorias ORDER BY orden, id');
  return rows;
}

export async function crear(datos) {
  const { rows: [c] } = await query(
    `INSERT INTO categorias (nombre, componentes, palabras, excluir, buscar_en, veces, limite, periodo, orden)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, (SELECT COALESCE(MAX(orden), 0) + 1 FROM categorias)) RETURNING *`,
    validar(datos),
  );
  return c;
}

export async function actualizar(id, datos) {
  const { rows: [c] } = await query(
    `UPDATE categorias SET nombre = $2, componentes = $3, palabras = $4, excluir = $5, buscar_en = $6,
       veces = $7, limite = $8, periodo = $9 WHERE id = $1 RETURNING *`,
    [id, ...validar(datos)],
  );
  if (!c) throw new HttpError(404, 'Categoría no encontrada');
  return c;
}

export async function eliminar(id) {
  const { rowCount } = await query('DELETE FROM categorias WHERE id = $1', [id]);
  if (!rowCount) throw new HttpError(404, 'Categoría no encontrada');
}

/** Corrección manual de una receta en una categoría: true (está), false (no está) o null (según palabras). */
export async function corregir(recetaId, categoriaId, incluida) {
  if (incluida === null || incluida === undefined) {
    await query('DELETE FROM receta_categorias WHERE receta_id = $1 AND categoria_id = $2', [recetaId, categoriaId]);
    return;
  }
  await query(
    `INSERT INTO receta_categorias (receta_id, categoria_id, incluida) VALUES ($1, $2, $3)
     ON CONFLICT (receta_id, categoria_id) DO UPDATE SET incluida = EXCLUDED.incluida`,
    [recetaId, categoriaId, Boolean(incluida)],
  );
}

/**
 * Categorías de cada receta según palabras clave y correcciones manuales.
 * Si viene "evitar" (ej. "mariscos, maní"), también dice qué recetas contienen esas palabras.
 * Responde { categorias: { receta_id: [categoria_id] }, corregidas: { receta_id: { categoria_id: bool } }, evitar: { receta_id: [palabra] } }
 */
export async function asignaciones({ evitar } = {}) {
  const [{ rows: categorias }, { rows: recetas }, { rows: ingredientes }, { rows: correcciones }] = await Promise.all([
    query('SELECT * FROM categorias'),
    query('SELECT id, nombre FROM recetas'),
    query('SELECT receta_id, producto_nombre FROM receta_ingredientes'),
    query('SELECT receta_id, categoria_id, incluida FROM receta_categorias'),
  ]);

  // Texto normalizado de cada receta: nombre e ingredientes por separado
  const textoIngredientes = new Map();
  for (const i of ingredientes) {
    textoIngredientes.set(i.receta_id, `${textoIngredientes.get(i.receta_id) ?? ''} | ${normalizar(i.producto_nombre)}`);
  }
  // "PAN+PALTA" = el texto debe tener las dos palabras
  const grupo = (palabra) => palabra.split('+').filter(Boolean).map(patronPalabra);
  const calza = (grupos, texto) => grupos.some((g) => g.length && g.every((p) => p.test(texto)));
  const reglas = categorias.map((c) => ({
    id: c.id, buscar_en: c.buscar_en, palabras: c.palabras.map(grupo), excluir: c.excluir.map(grupo),
  }));
  const palabrasEvitar = listaPalabras(evitar).map((p) => ({ palabra: p, patron: patronPalabra(p) }));

  const resultado = { categorias: {}, corregidas: {}, evitar: {} };
  for (const r of recetas) {
    const nombre = normalizar(r.nombre);
    const ingr = textoIngredientes.get(r.id) ?? '';
    const ids = [];
    for (const c of reglas) {
      const texto = c.buscar_en === 'nombre' ? nombre : c.buscar_en === 'ingredientes' ? ingr : `${nombre} | ${ingr}`;
      if (calza(c.palabras, texto) && !calza(c.excluir, texto)) ids.push(c.id);
    }
    if (ids.length) resultado.categorias[r.id] = ids;
    const encontradas = palabrasEvitar.filter((e) => e.patron.test(`${nombre} | ${ingr}`)).map((e) => e.palabra);
    if (encontradas.length) resultado.evitar[r.id] = encontradas;
  }

  // Las correcciones manuales mandan sobre las palabras
  for (const c of correcciones) {
    const actuales = new Set(resultado.categorias[c.receta_id] ?? []);
    if (c.incluida) actuales.add(c.categoria_id); else actuales.delete(c.categoria_id);
    resultado.categorias[c.receta_id] = [...actuales];
    (resultado.corregidas[c.receta_id] ??= {})[c.categoria_id] = c.incluida;
  }
  return resultado;
}
