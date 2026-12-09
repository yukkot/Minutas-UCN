// Completa las casillas vacías de la minuta tratando de cumplir las reglas.
// Por cada casilla elige, entre las recetas con categoría de ese componente:
//   1) ninguna que pase un máximo, se repita antes de los días configurados o tenga alimentos a evitar;
//   2) la que más ayude a los mínimos que faltan (lo que falta ÷ días que quedan del período);
//   3) si empatan, una al azar.
// Lo que no se pueda cumplir (por ejemplo, un mínimo de 10 en una minuta de 5 días) queda en los avisos.
import { categoriasQueCuentan, clave, diasSinRepetir, enOpcion, grupos, REVISAR_REPETIDOS, totalOpciones } from './evaluacion.js';

/** Para cada día, el índice de su grupo (semana o mes) y cuántos días le quedan al grupo desde ese día. */
function calendario(menu, periodo) {
  const total = menu.dias * menu.semanas;
  const grupoDe = new Array(total);
  const restantes = new Array(total);
  grupos(menu, periodo).forEach((g, gi) => {
    const dias = [...g.dias].sort((a, b) => a - b);
    dias.forEach((d, k) => { grupoDe[d] = gi; restantes[d] = dias.length - k; });
  });
  return { grupoDe, restantes };
}

/**
 * filas: [{ tiempo, componente, opcion }]; asignadas: { clave: receta_id } (se respetan las ya puestas).
 * Devuelve { asignadas: mapa nuevo, vacias: casillas que no se pudieron llenar }.
 */
export function completar({ menu, filas, asignadas, recetas, categorias, asignaciones, azar = Math.random }) {
  const porId = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const reglaDe = Object.fromEntries(menu.reglas.map((r) => [r.categoria_id, r]));
  const cal = { semana: calendario(menu, 'semana'), mes: calendario(menu, 'mes') };
  const nOpciones = totalOpciones(menu);
  const total = menu.dias * menu.semanas;
  const cuenta = (recetaId, componente) => categoriasQueCuentan(asignaciones, porId, recetaId, componente);
  const ventana = diasSinRepetir(menu);

  // Conteos y usos por opción (los platos compartidos suman en todas)
  const conteo = Array.from({ length: nOpciones }, () => new Map());
  const usos = Array.from({ length: nOpciones }, () => new Map());
  // Menús (opciones) en que entra una casilla: índices 0..N-1
  const opcionesDe = (tiempo, componente, opcion) =>
    Array.from({ length: nOpciones }, (_, k) => k).filter((k) => enOpcion(menu, { tiempo, componente, opcion }, k + 1));
  const llave = (catId, dia) => `${catId}|${cal[reglaDe[catId].periodo].grupoDe[dia]}`;

  function registrar(recetaId, dia, tiempo, componente, opcion) {
    for (const o of opcionesDe(tiempo, componente, opcion)) {
      for (const catId of cuenta(recetaId, componente)) {
        if (reglaDe[catId]) conteo[o].set(llave(catId, dia), (conteo[o].get(llave(catId, dia)) ?? 0) + 1);
      }
      if (!usos[o].has(recetaId)) usos[o].set(recetaId, []);
      usos[o].get(recetaId).push(dia);
    }
  }

  const resultado = { ...asignadas };
  for (const [k, recetaId] of Object.entries(asignadas)) {
    const [dia, tiempo, componente, opcion] = k.split('|');
    registrar(recetaId, Number(dia), tiempo, componente, Number(opcion));
  }

  // Recetas posibles por componente: con categoría de ese componente y sin alimentos a evitar
  const candidatos = {};
  // Las categorías que buscan solo en ingredientes (aceite, sal, limón) cuentan para las reglas,
  // pero no hacen que una receta sirva para ese componente: casi todas las recetas llevan aceite y sal.
  const definen = (recetaId, componente) => cuenta(recetaId, componente).some((id) => porId[id].buscar_en !== 'ingredientes');
  const posibles = (componente) => (candidatos[componente] ??=
    recetas.filter((r) => definen(r.id, componente) && !asignaciones.evitar[r.id]).map((r) => r.id));

  /** Puntaje de una receta en esa casilla, o null si no se puede poner. */
  function puntaje(recetaId, dia, fila, permitirRepetir) {
    const opcs = opcionesDe(fila.tiempo, fila.componente, fila.opcion);
    const revisar = !permitirRepetir && ventana > 0 && REVISAR_REPETIDOS.includes(fila.componente);
    if (revisar && opcs.some((o) => (usos[o].get(recetaId) ?? []).some((d) => Math.abs(d - dia) < ventana))) return null;
    if (fila.componente === 'principal') {
      for (let o = 1; o <= nOpciones; o++) {
        if (o !== fila.opcion && resultado[clave(dia, fila.tiempo, 'principal', o)] === recetaId) return null;
      }
    }
    let total_ = 0;
    for (const catId of cuenta(recetaId, fila.componente)) {
      const r = reglaDe[catId];
      if (!r) continue;
      for (const o of opcs) {
        const n = conteo[o].get(llave(catId, dia)) ?? 0;
        if (r.limite === 'max' && n >= r.veces) return null;
        if (r.limite === 'min' && n < r.veces) total_ += (r.veces - n) / cal[r.periodo].restantes[dia];
      }
    }
    return total_;
  }

  function elegir(dia, fila) {
    for (const permitirRepetir of [false, true]) {
      let mejor = -1;
      let empatadas = [];
      for (const recetaId of posibles(fila.componente)) {
        const p = puntaje(recetaId, dia, fila, permitirRepetir);
        if (p === null) continue;
        if (p > mejor + 1e-9) { mejor = p; empatadas = [recetaId]; } else if (Math.abs(p - mejor) <= 1e-9) empatadas.push(recetaId);
      }
      if (empatadas.length) return empatadas[Math.floor(azar() * empatadas.length)];
    }
    return null;
  }

  // Primero los platos compartidos y después los principales de cada opción
  const orden = [...filas].sort((a, b) => (a.componente === 'principal') - (b.componente === 'principal'));
  let vacias = 0;
  for (const fila of orden) {
    for (let dia = 0; dia < total; dia++) {
      const k = clave(dia, fila.tiempo, fila.componente, fila.opcion);
      if (resultado[k]) continue;
      const recetaId = elegir(dia, fila);
      if (recetaId === null) { vacias++; continue; }
      resultado[k] = recetaId;
      registrar(recetaId, dia, fila.tiempo, fila.componente, fila.opcion);
    }
  }
  return { asignadas: resultado, vacias };
}
