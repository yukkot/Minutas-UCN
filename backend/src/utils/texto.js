/** "Pollo al jugo, ají" -> "POLLO AL JUGO, AJI" (mayúsculas y sin tildes, para comparar textos) */
export const normalizar = (texto) =>
  String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Expresión que busca la palabra completa, aceptando plural en cada palabra:
 * "POROTO VERDE" calza con "POROTOS VERDES"; "AVE" no calza con "AVENA".
 */
export function patronPalabra(palabra) {
  const partes = normalizar(palabra).split(/\s+/).map((p) => `${escapar(p)}(S|ES)?`);
  return new RegExp(`(^|[^A-Z0-9])${partes.join('\\s+')}($|[^A-Z0-9])`);
}

/** "mariscos, maní" -> ["MARISCOS", "MANI"] */
export const listaPalabras = (valor) =>
  (Array.isArray(valor) ? valor : String(valor ?? '').split(','))
    .map(normalizar)
    .filter(Boolean);
