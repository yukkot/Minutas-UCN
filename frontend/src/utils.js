/** Busca un valor de calorías en los atributos (hasta definir la estructura oficial). */
export function kcal(receta) {
  if (!receta) return null;
  const clave = Object.keys(receta.atributos ?? {}).find((k) => /kcal|calor|energ/i.test(k));
  const valor = clave ? Number(receta.atributos[clave]) : NaN;
  return Number.isFinite(valor) ? valor : null;
}

export const formatoFecha = (iso) =>
  new Date(iso).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });

/** 0.18 -> "0,18"; null -> "" */
export const formatoNumero = (n, maxDecimales = 5) =>
  n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('es-CL', { maximumFractionDigits: maxDecimales });

/** Segundos -> "~45 s" | "~3 min" | "~1 h 10 min" */
export function formatoDuracion(segundos) {
  if (!Number.isFinite(segundos) || segundos < 0) return '';
  if (segundos < 60) return `~${Math.max(1, Math.round(segundos))} s`;
  const min = Math.round(segundos / 60);
  if (min < 60) return `~${min} min`;
  return `~${Math.floor(min / 60)} h ${min % 60} min`;
}
