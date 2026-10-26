import { useCallback, useState } from 'react';

/** Selección de filas por id (para eliminar en lote). */
export function useSeleccion() {
  const [seleccionados, setSeleccionados] = useState(() => new Set());

  const alternar = useCallback((id) => setSeleccionados((prev) => {
    const nuevo = new Set(prev);
    if (nuevo.has(id)) nuevo.delete(id); else nuevo.add(id);
    return nuevo;
  }), []);

  /** Si todos los ids están marcados los desmarca; si no, los marca todos. */
  const alternarTodos = useCallback((ids) => setSeleccionados((prev) => {
    const todos = ids.every((id) => prev.has(id));
    const nuevo = new Set(prev);
    ids.forEach((id) => (todos ? nuevo.delete(id) : nuevo.add(id)));
    return nuevo;
  }), []);

  const limpiar = useCallback(() => setSeleccionados(new Set()), []);
  return { seleccionados, alternar, alternarTodos, limpiar };
}
