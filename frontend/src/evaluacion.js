// Avisos en vivo de la minuta (fase 2): reglas de frecuencia, platos repetidos y alimentos a evitar.
// Cada opción de plato principal se evalúa como un menú completo: los platos compartidos + su principal.
import { DIAS } from './constants.js';
import { fechaDe } from './utils.js';

// Repetidos: solo plato principal y acompañamiento (entradas, frutas, agua o leche se repiten a diario).
// Los días los define cada minuta; 0 = no revisar.
export const REVISAR_REPETIDOS = ['principal', 'acompanamiento'];
export const diasSinRepetir = (menu) => menu.dias_sin_repetir ?? 5;

/** Clave de una casilla: día | tiempo | componente | opción */
export const clave = (dia, tiempo, componente, opcion) => `${dia}|${tiempo}|${componente}|${opcion}`;
const claveDe = (it) => clave(it.dia, it.tiempo, it.componente, it.opcion);

/** Día 0..N de la minuta -> { semana, i, fecha, texto: "Lun 7-12" o "S1 Lunes" } */
export function datosDia(menu, dia) {
  const semana = Math.floor(dia / menu.dias);
  const i = dia % menu.dias;
  const fecha = fechaDe(menu.fecha_inicio, semana, i);
  const texto = fecha
    ? `${DIAS[i].slice(0, 3)} ${fecha.toLocaleDateString('es-CL', { day: 'numeric', month: 'numeric' })}`
    : `S${semana + 1} ${DIAS[i]}`;
  return { semana, i, fecha, texto };
}

/** Grupos de días donde se evalúa una regla: cada semana, o cada mes (por calendario si hay fecha; si no, toda la minuta). */
export function grupos(menu, periodo) {
  const mapa = new Map();
  for (let dia = 0; dia < menu.dias * menu.semanas; dia++) {
    const { semana, fecha } = datosDia(menu, dia);
    let id, etiqueta;
    if (periodo === 'semana') { id = semana; etiqueta = `semana ${semana + 1}`; }
    else if (fecha) { id = `${fecha.getFullYear()}-${fecha.getMonth()}`; etiqueta = fecha.toLocaleDateString('es-CL', { month: 'long' }); }
    else { id = 'todo'; etiqueta = 'minuta'; }
    if (!mapa.has(id)) mapa.set(id, { etiqueta, dias: new Set() });
    mapa.get(id).dias.add(dia);
  }
  return [...mapa.values()];
}

/** Categorías de la receta que cuentan en ese componente (una categoría puede servir en varios). */
export const categoriasQueCuentan = (asignaciones, porId, recetaId, componente) =>
  (asignaciones.categorias[recetaId] ?? []).filter((id) => porId[id]?.componentes.includes(componente));

/** Opciones de plato principal de un tiempo de comida (cada tiempo puede tener las suyas). */
export const opcionesDe = (menu, tiempo) =>
  Math.max(1, menu.tiempos?.find((t) => t.id === tiempo)?.opciones ?? menu.opciones ?? 1);

/** Total de opciones de la minuta: el máximo entre sus tiempos de comida. */
export const totalOpciones = (menu) =>
  Math.max(1, menu.opciones ?? 1, ...(menu.tiempos ?? []).map((t) => t.opciones ?? 1));

/**
 * ¿La casilla entra en el menú de la opción k (1..N)? Los platos compartidos siempre; el principal si es
 * de esa opción, o la última de su tiempo (almuerzo con 2 opciones y cena con 1: la opción 2 usa la cena 1).
 */
export const enOpcion = (menu, it, k) =>
  it.componente !== 'principal' || it.opcion === Math.min(k, opcionesDe(menu, it.tiempo));

/** Un camino por opción: los platos compartidos + el plato principal de esa opción. */
export function caminos(menu, items) {
  return Array.from({ length: totalOpciones(menu) }, (_, k) => ({
    opcion: k + 1,
    items: items.filter((it) => enOpcion(menu, it, k + 1)),
  }));
}

/**
 * items: [{ dia, tiempo, componente, opcion, receta_id }]; asignaciones: respuesta de /categorias/asignaciones.
 * Devuelve { reglas: [{ ok, texto }], repetidos: [texto], evitar: [texto], sinCategoria, marcadas: Set(clave) }
 * "marcadas" son las casillas que causan una falla (máximos pasados, repetidos, alimentos a evitar).
 */
export function evaluar({ menu, items, categorias, asignaciones, nombreReceta }) {
  const porId = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const cuenta = (it) => categoriasQueCuentan(asignaciones, porId, it.receta_id, it.componente);
  const variasOpciones = totalOpciones(menu) > 1;
  const marcadas = new Set();

  // Reglas: las del plato principal se revisan por opción; las demás una vez (son platos compartidos)
  const reglas = [];
  for (const r of menu.reglas) {
    const cat = porId[r.categoria_id];
    if (!cat) continue;
    const porOpcion = variasOpciones && cat.componentes.includes('principal');
    const lista = porOpcion ? caminos(menu, items) : [{ opcion: null, items }];
    const sufijo = `${r.limite === 'min' ? 'mín.' : 'máx.'} ${r.veces} por ${r.periodo}`;
    const fallas = [];
    let conteos = null;
    for (const c of lista) {
      const delaCategoria = c.items.filter((it) => cuenta(it).includes(cat.id));
      const resultado = grupos(menu, r.periodo).map((g) => {
        const platos = delaCategoria.filter((it) => g.dias.has(it.dia));
        return { ...g, platos, ok: r.limite === 'min' ? platos.length >= r.veces : platos.length <= r.veces };
      });
      const malos = resultado.filter((g) => !g.ok);
      if (malos.length) {
        const prefijo = c.opcion ? `Opción ${c.opcion} · ` : '';
        fallas.push(`${prefijo}${cat.nombre}: ${malos.map((g) => `${g.etiqueta}: ${g.platos.length}`).join(' · ')} de ${sufijo}`);
        if (r.limite === 'max') malos.forEach((g) => g.platos.forEach((it) => marcadas.add(claveDe(it))));
      } else if (conteos === null) {
        conteos = resultado.map((g) => g.platos.length).join(' · ');
      }
    }
    if (fallas.length) fallas.forEach((texto) => reglas.push({ ok: false, texto }));
    else reglas.push({ ok: true, texto: `${cat.nombre}: ${porOpcion ? 'cumple en cada opción' : conteos} (${sufijo})` });
  }
  reglas.sort((a, b) => a.ok - b.ok);

  // Misma receta antes de N días (plato principal y acompañamiento), dentro de cada opción
  const repetidos = new Map(); // texto único por par de casillas
  const ventana = diasSinRepetir(menu);
  for (const c of ventana > 0 ? caminos(menu, items) : []) {
    const porReceta = new Map();
    for (const it of c.items) {
      if (!REVISAR_REPETIDOS.includes(it.componente)) continue;
      if (!porReceta.has(it.receta_id)) porReceta.set(it.receta_id, []);
      porReceta.get(it.receta_id).push(it);
    }
    for (const [recetaId, lista] of porReceta) {
      const orden = [...lista].sort((a, b) => a.dia - b.dia);
      for (let k = 1; k < orden.length; k++) {
        const [a, b] = [orden[k - 1], orden[k]];
        if (b.dia - a.dia >= ventana) continue;
        const id = `${claveDe(a)}~${claveDe(b)}`;
        if (repetidos.has(id)) continue;
        repetidos.set(id, `${nombreReceta(recetaId)}: ${datosDia(menu, a.dia).texto} y ${datosDia(menu, b.dia).texto}`);
        marcadas.add(claveDe(a)).add(claveDe(b));
      }
    }
  }
  // Misma receta en dos opciones el mismo día
  const principales = new Map();
  for (const it of items.filter((x) => x.componente === 'principal')) {
    const id = `${it.dia}|${it.tiempo}|${it.receta_id}`;
    if (principales.has(id)) {
      repetidos.set(`op~${id}`, `${nombreReceta(it.receta_id)}: misma receta en dos opciones (${datosDia(menu, it.dia).texto})`);
      marcadas.add(claveDe(it)).add(claveDe(principales.get(id)));
    } else {
      principales.set(id, it);
    }
  }

  // Recetas con alimentos a evitar (alergias)
  const evitar = items.filter((it) => asignaciones.evitar[it.receta_id]).map((it) => {
    marcadas.add(claveDe(it));
    return `${nombreReceta(it.receta_id)} (${datosDia(menu, it.dia).texto}): ${asignaciones.evitar[it.receta_id].join(', ')}`;
  });

  const sinCategoria = items.filter((it) => !cuenta(it).length).length;
  return { reglas, repetidos: [...repetidos.values()], evitar, sinCategoria, marcadas };
}
