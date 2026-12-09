// Plantilla base: si no hay ninguna plantilla, se crea al iniciar el servidor.
// Parte de la minuta de ejemplo del cliente (prueba1, fichas diarias y ejemplo JUNAEB para el desayuno),
// con cada plato cambiado por la receta más parecida del catálogo (con ingredientes) y ajustada a las reglas.
// Se puede editar o borrar; si se borran todas, vuelve a crearse en el próximo inicio.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { query } from '../db/pool.js';
import { normalizar } from '../utils/texto.js';
import { crear, guardarReglas, actualizar } from './menus.service.js';

const ARCHIVO = path.join(path.dirname(fileURLToPath(import.meta.url)), '../datos/plantilla-base.json');
const LISTA = 'Plantilla base';

/**
 * Id de cada receta de la plantilla: usa la receta que ya exista con ese código y nombre (catálogo de recetas);
 * si no, una con el mismo nombre (prefiere las que tienen ingredientes); si no hay, la crea sin ingredientes
 * en la lista "Plantilla base".
 */
async function recetasDe(platos) {
  const { rows: existentes } = await query(
    `SELECT r.id, r.codigo, r.nombre FROM recetas r
     ORDER BY EXISTS (SELECT 1 FROM receta_ingredientes i WHERE i.receta_id = r.id) DESC, r.id`,
  );
  const porNombre = new Map();
  const porCodigo = new Map();
  for (const r of existentes) {
    if (!porNombre.has(normalizar(r.nombre))) porNombre.set(normalizar(r.nombre), r.id);
    const k = `${r.codigo}|${normalizar(r.nombre)}`;
    if (!porCodigo.has(k)) porCodigo.set(k, r.id);
  }
  const nombres = [...new Set(platos.map((p) => p.receta))];

  let listaId = null;
  let n = 0;
  for (const nombre of nombres) {
    if (porNombre.has(normalizar(nombre))) continue;
    if (listaId === null) {
      await query(
        `INSERT INTO listas (tipo, nombre, descripcion) VALUES ('recetas', $1, 'Recetas de la plantilla base (sin ingredientes)')
         ON CONFLICT (tipo, nombre) DO NOTHING`, [LISTA],
      );
      listaId = (await query("SELECT id FROM listas WHERE tipo = 'recetas' AND nombre = $1", [LISTA])).rows[0].id;
      const { rows: [{ total }] } = await query('SELECT count(*)::int AS total FROM recetas WHERE lista_id = $1', [listaId]);
      n = total;
    }
    n += 1;
    const { rows: [r] } = await query(
      'INSERT INTO recetas (lista_id, codigo, nombre, sin_receta) VALUES ($1, $2, $3, true) RETURNING id',
      [listaId, `PB-${String(n).padStart(3, '0')}`, nombre],
    );
    porNombre.set(normalizar(nombre), r.id);
  }
  return (plato) => porCodigo.get(`${plato.codigo}|${normalizar(plato.receta)}`) ?? porNombre.get(normalizar(plato.receta));
}

/** Crea la plantilla base si no existe ninguna plantilla. Devuelve true si la creó. */
export async function asegurarPlantillaBase() {
  const { rows: [hay] } = await query('SELECT 1 FROM menus WHERE es_plantilla LIMIT 1');
  if (hay) return false;
  const datos = JSON.parse(await readFile(ARCHIVO, 'utf8'));
  const idDe = await recetasDe(datos.items);

  const menu = await crear({ nombre: datos.nombre, ...datos.configuracion });
  await actualizar(menu.id, {
    es_plantilla: true,
    items: datos.items.map((i) => ({ dia: i.dia, tiempo: i.tiempo, componente: i.componente, opcion: i.opcion, receta_id: idDe(i) })),
  });

  // Reglas del almuerzo con las que se ajustó la plantilla (por nombre de categoría; si no existe, se omite)
  const { rows: categorias } = await query('SELECT id, nombre FROM categorias');
  const idCategoria = new Map(categorias.map((c) => [normalizar(c.nombre), c.id]));
  await guardarReglas(menu.id, datos.reglas
    .filter((r) => idCategoria.has(normalizar(r.categoria)))
    .map((r) => ({ categoria_id: idCategoria.get(normalizar(r.categoria)), veces: r.veces, limite: r.limite, periodo: r.periodo })));
  return true;
}

/**
 * Une los productos de las recetas de la plantilla con su alimento de la tabla de composición
 * (y gramos por unidad, o "no es alimento"). Solo completa los que no tienen unión: nunca cambia una ya hecha.
 * El alimento se busca por nombre y fuente; si no está en la tabla, ese producto se omite. Devuelve cuántas agregó.
 */
export async function asegurarUnionesBase() {
  const { uniones = [] } = JSON.parse(await readFile(ARCHIVO, 'utf8'));
  const { rows: tabla } = await query('SELECT id, nombre, fuente FROM ingredientes ORDER BY id');
  const idAlimento = new Map();
  for (const a of tabla) {
    const k = `${normalizar(a.nombre)}|${a.fuente}`;
    if (!idAlimento.has(k)) idAlimento.set(k, a.id);
  }
  const filas = uniones
    .map((u) => ({ ...u, ingrediente_id: u.alimento ? idAlimento.get(`${normalizar(u.alimento)}|${u.fuente}`) ?? null : null }))
    .filter((u) => u.no_alimento || u.ingrediente_id !== null);
  if (!filas.length) return 0;
  const { rowCount } = await query(
    `INSERT INTO producto_alimento (producto, ingrediente_id, gramos_unidad, no_alimento)
     SELECT x.producto, x.ingrediente_id, x.gramos_unidad, x.no_alimento
     FROM jsonb_to_recordset($1::jsonb) AS x(producto text, ingrediente_id int, gramos_unidad numeric, no_alimento boolean)
     ON CONFLICT (producto) DO NOTHING`,
    [JSON.stringify(filas.map((u) => ({ producto: u.producto, ingrediente_id: u.ingrediente_id,
      gramos_unidad: u.gramos_unidad ?? null, no_alimento: u.no_alimento ?? null })))],
  );
  return rowCount;
}
