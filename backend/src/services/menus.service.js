import { query, withTransaction } from '../db/pool.js';
import { recortarPlantilla } from './plantillas.recorte.js';
import { HttpError } from '../utils/HttpError.js';

// Tiempos de comida en el orden del día (manual, p. 9)
export const TIEMPOS = ['desayuno', 'almuerzo', 'once', 'cena', 'colacion'];

// Componentes posibles de cada tiempo de comida (manual, Tabla 3)
const PARTES_DESAYUNO = ['porcion_liquida', 'porcion_solida', 'acompanamiento'];
const PARTES_ALMUERZO = ['sopa', 'entrada', 'principal', 'acompanamiento', 'postre', 'bebestible'];
export const COMPONENTES = {
  desayuno: PARTES_DESAYUNO,
  almuerzo: PARTES_ALMUERZO,
  once: PARTES_DESAYUNO,
  cena: PARTES_ALMUERZO,
  colacion: ['colacion'],
};

const ZONAS = ['norte_grande', 'norte_chico', 'centro', 'sur'];
const TIPOS_MINUTA = ['fija', 'variable', 'ciclica'];
const MAX_DIAS = 84; // 12 semanas × 7 días

// Si no se eligen tiempos: solo almuerzo, como en la minuta del cliente
const TIEMPOS_POR_DEFECTO = [{ id: 'almuerzo', porcentaje: null, componentes: ['entrada', 'principal', 'acompanamiento', 'postre'] }];

const vacio = (v) => v === undefined || v === null || v === '';
const entero = (v, min, max) => Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;

function validarTiempos(tiempos) {
  if (!Array.isArray(tiempos) || !tiempos.length) throw new HttpError(400, 'Elige al menos un tiempo de comida');
  const vistos = new Set();
  const limpios = tiempos.map((t) => {
    if (!TIEMPOS.includes(t?.id)) throw new HttpError(400, `Tiempo de comida desconocido: ${t?.id}`);
    if (vistos.has(t.id)) throw new HttpError(400, `Tiempo de comida repetido: ${t.id}`);
    vistos.add(t.id);
    const porcentaje = vacio(t.porcentaje) ? null : Number(t.porcentaje);
    if (porcentaje !== null && !(porcentaje >= 0 && porcentaje <= 100)) throw new HttpError(400, `El % de ${t.id} debe estar entre 0 y 100`);
    const opciones = t.opciones === undefined || t.opciones === null || t.opciones === '' ? 1 : Number(t.opciones);
    if (!entero(opciones, 1, 3)) throw new HttpError(400, `Las opciones de plato principal de ${t.id} deben ser de 1 a 3`);
    const componentes = (t.componentes ?? []).filter((c) => COMPONENTES[t.id].includes(c));
    if (!componentes.length) throw new HttpError(400, `Elige al menos un componente para ${t.id}`);
    return { id: t.id, porcentaje, opciones, componentes: COMPONENTES[t.id].filter((c) => componentes.includes(c)) };
  });
  return limpios.sort((a, b) => TIEMPOS.indexOf(a.id) - TIEMPOS.indexOf(b.id));
}

/** Valida los campos de configuración que vengan y los deja listos para la BD ('' -> null). */
function configuracion(datos) {
  const c = {};
  if (datos.nombre !== undefined) {
    if (!String(datos.nombre).trim()) throw new HttpError(400, 'El nombre no puede estar vacío');
    c.nombre = String(datos.nombre).trim();
  }
  if (datos.dias !== undefined) {
    if (![5, 6, 7].includes(Number(datos.dias))) throw new HttpError(400, 'Los días por semana deben ser 5, 6 o 7');
    c.dias = Number(datos.dias);
  }
  if (datos.semanas !== undefined) {
    if (!entero(datos.semanas, 1, 12)) throw new HttpError(400, 'Las semanas deben ser de 1 a 12');
    c.semanas = Number(datos.semanas);
  }
  if (datos.fecha_inicio !== undefined) {
    if (!vacio(datos.fecha_inicio) && !/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha_inicio)) throw new HttpError(400, 'Fecha de inicio inválida');
    c.fecha_inicio = vacio(datos.fecha_inicio) ? null : datos.fecha_inicio;
  }
  if (datos.servicio !== undefined) c.servicio = vacio(datos.servicio) ? null : String(datos.servicio).trim();
  if (datos.kcal !== undefined) {
    if (!vacio(datos.kcal) && !(Number(datos.kcal) > 0)) throw new HttpError(400, 'Las kcal deben ser mayores que 0');
    c.kcal = vacio(datos.kcal) ? null : Number(datos.kcal);
  }
  if (datos.tiempos !== undefined) {
    const tiempos = validarTiempos(datos.tiempos);
    c.tiempos = JSON.stringify(tiempos);
    // "opciones" de la minuta = el máximo entre sus tiempos de comida (cada tiempo tiene las suyas)
    c.opciones = Math.max(...tiempos.map((t) => t.opciones));
  }
  if (datos.opciones !== undefined) {
    if (!entero(datos.opciones, 1, 3)) throw new HttpError(400, 'Las opciones de plato principal deben ser de 1 a 3');
    c.opciones = Number(datos.opciones);
  }
  if (datos.tipo_minuta !== undefined) {
    if (!vacio(datos.tipo_minuta) && !TIPOS_MINUTA.includes(datos.tipo_minuta)) throw new HttpError(400, 'Tipo de minuta inválido');
    c.tipo_minuta = vacio(datos.tipo_minuta) ? null : datos.tipo_minuta;
  }
  if (datos.ciclo_dias !== undefined) {
    if (!vacio(datos.ciclo_dias) && !entero(datos.ciclo_dias, 1, MAX_DIAS)) throw new HttpError(400, 'Los días del ciclo deben ser de 1 a 84');
    c.ciclo_dias = vacio(datos.ciclo_dias) ? null : Number(datos.ciclo_dias);
  }
  if (datos.zona !== undefined) {
    if (!vacio(datos.zona) && !ZONAS.includes(datos.zona)) throw new HttpError(400, 'Zona inválida');
    c.zona = vacio(datos.zona) ? null : datos.zona;
  }
  if (datos.entradas !== undefined) {
    if (!entero(datos.entradas, 1, 2)) throw new HttpError(400, 'Las entradas por día deben ser 1 o 2');
    c.entradas = Number(datos.entradas);
  }
  if (datos.dias_sin_repetir !== undefined) {
    if (!entero(datos.dias_sin_repetir, 0, MAX_DIAS)) throw new HttpError(400, 'Los días sin repetir deben ser de 0 a 84');
    c.dias_sin_repetir = Number(datos.dias_sin_repetir);
  }
  if (datos.es_plantilla !== undefined) c.es_plantilla = Boolean(datos.es_plantilla);
  if (datos.alergias !== undefined) c.alergias = vacio(datos.alergias) ? null : String(datos.alergias).trim();
  return c;
}

function validarItems(items) {
  if (!Array.isArray(items)) throw new HttpError(400, '"items" debe ser un arreglo');
  for (const it of items) {
    if (!Number.isInteger(it.dia) || it.dia < 0 || it.dia >= MAX_DIAS) throw new HttpError(400, 'Día inválido');
    if (!TIEMPOS.includes(it.tiempo)) throw new HttpError(400, 'Tiempo de comida inválido');
    if (!COMPONENTES[it.tiempo].includes(it.componente)) throw new HttpError(400, 'Componente inválido');
    if (!Number.isInteger(it.opcion) || it.opcion < 1 || it.opcion > 4) throw new HttpError(400, 'Opción inválida');
    if (!Number.isInteger(it.receta_id)) throw new HttpError(400, 'Receta inválida');
  }
}

export async function listar() {
  const { rows } = await query('SELECT * FROM menus ORDER BY actualizado_en DESC');
  return rows;
}

export async function obtener(id) {
  const { rows: [menu] } = await query('SELECT * FROM menus WHERE id = $1', [id]);
  if (!menu) throw new HttpError(404, 'Minuta no encontrada');
  const { rows: items } = await query(
    `SELECT mi.dia, mi.tiempo, mi.componente, mi.opcion, mi.receta_id, r.nombre AS receta_nombre
     FROM menu_items mi JOIN recetas r ON r.id = mi.receta_id
     WHERE mi.menu_id = $1 ORDER BY mi.dia`,
    [id],
  );
  const { rows: reglas } = await query(
    'SELECT categoria_id, veces, limite, periodo FROM menu_reglas WHERE menu_id = $1', [id],
  );
  return { ...menu, items, reglas };
}

/** Crea una minuta. Con plantilla_id, parte de los platos de esa plantilla (recortada). Las reglas no se copian. */
export async function crear({ plantilla_id: plantillaId, ...datos }) {
  const c = configuracion({ nombre: 'Minuta', dias: 5, semanas: 1, tiempos: TIEMPOS_POR_DEFECTO, ...datos });
  const columnas = Object.keys(c);
  const { rows: [menu] } = await query(
    `INSERT INTO menus (${columnas.join(', ')}) VALUES (${columnas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    Object.values(c),
  );
  if (plantillaId === undefined || plantillaId === null || plantillaId === '') return { ...menu, items: [], reglas: [] };
  const plantilla = await obtener(Number(plantillaId));
  return actualizar(menu.id, { items: recortarPlantilla(plantilla, menu) });
}

/** Actualiza los campos de configuración que vengan y, si viene "items", reemplaza todas las asignaciones. */
export async function actualizar(id, { items, ...datos }) {
  const c = configuracion(datos);
  if (items !== undefined) validarItems(items);
  await withTransaction(async (db) => {
    const columnas = Object.keys(c);
    const asignar = columnas.map((col, i) => `${col} = $${i + 2}`).concat('actualizado_en = now()').join(', ');
    const { rowCount } = await db.query(`UPDATE menus SET ${asignar} WHERE id = $1`, [id, ...Object.values(c)]);
    if (!rowCount) throw new HttpError(404, 'Minuta no encontrada');
    if (items === undefined) return;
    await db.query('DELETE FROM menu_items WHERE menu_id = $1', [id]);
    for (const it of items) {
      await db.query(
        'INSERT INTO menu_items (menu_id, dia, tiempo, componente, opcion, receta_id) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, it.dia, it.tiempo, it.componente, it.opcion, it.receta_id],
      );
    }
  });
  return obtener(id);
}

/** Reemplaza las reglas de frecuencia de la minuta: [{ categoria_id, veces, limite, periodo }] */
export async function guardarReglas(id, reglas) {
  if (!Array.isArray(reglas)) throw new HttpError(400, '"reglas" debe ser un arreglo');
  for (const r of reglas) {
    if (!Number.isInteger(r.categoria_id)) throw new HttpError(400, 'Categoría inválida');
    if (!Number.isInteger(r.veces) || r.veces < 0) throw new HttpError(400, 'Las veces deben ser un entero desde 0');
    if (!['min', 'max'].includes(r.limite)) throw new HttpError(400, 'El límite debe ser mín o máx');
    if (!['semana', 'mes'].includes(r.periodo)) throw new HttpError(400, 'El período debe ser semana o mes');
  }
  await withTransaction(async (db) => {
    const { rowCount } = await db.query('UPDATE menus SET actualizado_en = now() WHERE id = $1', [id]);
    if (!rowCount) throw new HttpError(404, 'Minuta no encontrada');
    await db.query('DELETE FROM menu_reglas WHERE menu_id = $1', [id]);
    for (const r of reglas) {
      await db.query(
        'INSERT INTO menu_reglas (menu_id, categoria_id, veces, limite, periodo) VALUES ($1, $2, $3, $4, $5)',
        [id, r.categoria_id, r.veces, r.limite, r.periodo],
      );
    }
  });
  return obtener(id);
}

export async function eliminar(id) {
  const { rowCount } = await query('DELETE FROM menus WHERE id = $1', [id]);
  if (!rowCount) throw new HttpError(404, 'Minuta no encontrada');
}
