/** "Porotos con riendas" -> "POROTOS CON RIENDAS" (mayúsculas y sin tildes, para comparar) */
export const normalizar = (texto) =>
  String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

/**
 * Busca recetas cuyo nombre tenga todas las palabras escritas (sin importar tildes ni orden).
 * Devuelve primero las sugeridas (con categoría del componente) y después el resto: ninguna queda fuera.
 */
export function buscarRecetas({ recetas, texto, sugeridas }) {
  const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
  const encontradas = recetas.filter((r) => {
    const nombre = normalizar(r.nombre);
    return palabras.every((p) => nombre.includes(p));
  });
  return {
    sugeridas: encontradas.filter((r) => sugeridas.has(r.id)),
    otras: encontradas.filter((r) => !sugeridas.has(r.id)),
  };
}
