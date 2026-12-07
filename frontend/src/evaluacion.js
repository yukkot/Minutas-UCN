// Avisos en vivo de la minuta (fase 2): reglas de frecuencia, platos repetidos y alimentos a evitar.
import { DIAS } from './constants.js';
import { fechaDe } from './utils.js';

const DIAS_SIN_REPETIR = 12; // el manual pide variedad de recetas por al menos 12 días
const SIN_REVISAR_REPETIDOS = ['bebestible', 'porcion_liquida']; // agua o leche se repiten a diario

/** Día 0..N de la minuta -> { semana, i, texto: "Lun 7-12" o "S1 Lunes" } */
export function datosDia(menu, dia) {
  const semana = Math.floor(dia / menu.dias);
  const i = dia % menu.dias;
  const fecha = fechaDe(menu.fecha_inicio, semana, i);
  const texto = fecha
    ? `${DIAS[i].slice(0, 3)} ${fecha.toLocaleDateString('es-CL', { day: 'numeric', month: 'numeric' })}`
    : `S${semana + 1} ${DIAS[i]}`;
  return { semana, i, fecha, texto };
}

/** Grupos de días donde se evalúa una regla: cada semana, o cada mes (por calendario si hay fecha). */
function grupos(menu, periodo) {
  const total = menu.dias * menu.semanas;
  const mapa = new Map();
  for (let dia = 0; dia < total; dia++) {
    const { semana, fecha } = datosDia(menu, dia);
    let clave, etiqueta;
    if (periodo === 'semana') { clave = semana; etiqueta = `semana ${semana + 1}`; }
    else if (fecha) { clave = `${fecha.getFullYear()}-${fecha.getMonth()}`; etiqueta = fecha.toLocaleDateString('es-CL', { month: 'long' }); }
    else { clave = 'todo'; etiqueta = 'minuta'; }
    if (!mapa.has(clave)) mapa.set(clave, { etiqueta, dias: new Set() });
    mapa.get(clave).dias.add(dia);
  }
  return [...mapa.values()];
}

/**
 * items: [{ dia, tiempo, componente, opcion, receta_id }]
 * asignaciones: respuesta de /categorias/asignaciones
 * Devuelve { reglas: [{ ok, texto }], repetidos: [texto], evitar: [texto], sinCategoria: número }
 */
export function evaluar({ menu, items, categorias, asignaciones, nombreReceta }) {
  const porId = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const categoriasDe = (it) =>
    (asignaciones.categorias[it.receta_id] ?? []).filter((id) => porId[id]?.componente === it.componente);

  // Reglas de frecuencia: una línea por regla; si falla, dice en qué semana o mes
  const reglas = menu.reglas.map((r) => {
    const cat = porId[r.categoria_id];
    if (!cat) return null;
    const dias = items.filter((it) => categoriasDe(it).includes(cat.id)).map((it) => it.dia);
    const limite = r.limite === 'min' ? 'mín.' : 'máx.';
    const resultado = grupos(menu, r.periodo).map((g) => {
      const cuenta = dias.filter((d) => g.dias.has(d)).length;
      return { ...g, cuenta, ok: r.limite === 'min' ? cuenta >= r.veces : cuenta <= r.veces };
    });
    const fallas = resultado.filter((g) => !g.ok);
    const ok = fallas.length === 0;
    const detalle = ok
      ? resultado.map((g) => g.cuenta).join(' · ')
      : fallas.map((g) => `${g.etiqueta}: ${g.cuenta}`).join(' · ');
    return { ok, texto: `${cat.nombre}: ${detalle} de ${limite} ${r.veces} por ${r.periodo}` };
  }).filter(Boolean).sort((a, b) => a.ok - b.ok);

  // Misma receta antes de 12 días
  const repetidos = [];
  const diasPorReceta = new Map();
  for (const it of items) {
    if (SIN_REVISAR_REPETIDOS.includes(it.componente)) continue;
    if (!diasPorReceta.has(it.receta_id)) diasPorReceta.set(it.receta_id, []);
    diasPorReceta.get(it.receta_id).push(it.dia);
  }
  for (const [recetaId, dias] of diasPorReceta) {
    const orden = [...dias].sort((a, b) => a - b);
    for (let k = 1; k < orden.length; k++) {
      if (orden[k] - orden[k - 1] < DIAS_SIN_REPETIR) {
        repetidos.push(`${nombreReceta(recetaId)}: ${datosDia(menu, orden[k - 1]).texto} y ${datosDia(menu, orden[k]).texto}`);
      }
    }
  }

  // Recetas con alimentos a evitar (alergias)
  const evitar = items
    .filter((it) => asignaciones.evitar[it.receta_id])
    .map((it) => `${nombreReceta(it.receta_id)} (${datosDia(menu, it.dia).texto}): ${asignaciones.evitar[it.receta_id].join(', ')}`);

  const sinCategoria = items.filter((it) => !categoriasDe(it).length).length;
  return { reglas, repetidos, evitar, sinCategoria };
}
