// Recorte de una plantilla a la configuración de una minuta nueva (sin base de datos, para poder probarlo).

/**
 * Casillas de una plantilla recortadas a la configuración de una minuta nueva: se conservan los días de la semana
 * que tenga la minuta (lunes a viernes, etc.), los tiempos, componentes y opciones que tenga, y si la minuta
 * tiene más semanas que la plantilla, las semanas se repiten en ciclo.
 */
export function recortarPlantilla(plantilla, menu) {
  const tiempos = Object.fromEntries(menu.tiempos.map((t) => [t.id, t]));
  const maxOpcion = (it) => {
    if (it.componente === 'principal') return tiempos[it.tiempo].opciones ?? 1;
    if (it.componente === 'entrada') return menu.entradas ?? 1;
    return 1;
  };
  const items = [];
  for (const it of plantilla.items) {
    const diaSemana = it.dia % plantilla.dias;
    if (diaSemana >= menu.dias) continue;
    if (!tiempos[it.tiempo]?.componentes.includes(it.componente) || it.opcion > maxOpcion(it)) continue;
    for (let s = Math.floor(it.dia / plantilla.dias); s < menu.semanas; s += plantilla.semanas) {
      items.push({ dia: s * menu.dias + diaSemana, tiempo: it.tiempo, componente: it.componente, opcion: it.opcion, receta_id: it.receta_id });
    }
  }
  return items;
}
