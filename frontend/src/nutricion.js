// Cálculo de nutrientes de la fase 3 (sin pantalla, para poder probarlo).

/** Valor de un nutriente de una línea: alimento × gramos al plato ÷ porción del alimento. null = sin dato. */
export function valor(linea, nutriente) {
  const a = linea.alimento;
  const dato = a?.nutrientes?.[nutriente];
  if (!a || linea.gramos_neto === null || dato === null || dato === undefined) return null;
  return (Number(dato) * linea.gramos_neto) / a.porcion_g;
}

/** Suma de una lista de líneas para cada nutriente (sin dato cuenta 0). */
export const sumar = (lineas, claves) =>
  Object.fromEntries(claves.map((k) => [k, lineas.reduce((s, l) => s + (valor(l, k) ?? 0), 0)]));
