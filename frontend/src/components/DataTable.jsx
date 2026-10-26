const esNumero = (v) => typeof v === 'number';

/**
 * Tabla genérica: las columnas salen de las claves de las filas.
 * Opcional (para tablas con CRUD):
 *   ids               ids de cada fila, en el mismo orden que "filas"
 *   seleccionados     Set de ids marcados  -> agrega una columna de casillas
 *   onAlternar(id)    / onAlternarTodos()
 *   acciones(id)      contenido de la última columna (botones Editar / Eliminar)
 */
export default function DataTable({ filas, vacio = 'Sin datos todavía.', ids, seleccionados, onAlternar, onAlternarTodos, acciones }) {
  if (!filas?.length) return <div className="empty">{vacio}</div>;
  const columnas = [...new Set(filas.flatMap(Object.keys))];
  const conSeleccion = Boolean(ids && seleccionados);
  const todos = conSeleccion && ids.every((id) => seleccionados.has(id));

  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {conSeleccion && (
              <th className="col-check">
                <input type="checkbox" aria-label="Seleccionar todos los de esta página" checked={todos} onChange={onAlternarTodos} />
              </th>
            )}
            {columnas.map((c) => <th key={c}>{c}</th>)}
            {acciones && <th className="col-acciones">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => {
            const id = ids?.[i];
            return (
              <tr key={id ?? i} className={conSeleccion && seleccionados.has(id) ? 'fila-abierta' : undefined}>
                {conSeleccion && (
                  <td className="col-check">
                    <input type="checkbox" aria-label="Seleccionar fila" checked={seleccionados.has(id)} onChange={() => onAlternar(id)} />
                  </td>
                )}
                {columnas.map((c) => (
                  <td key={c} className={esNumero(fila[c]) ? 'num' : undefined}>{fila[c] ?? ''}</td>
                ))}
                {acciones && <td className="col-acciones">{acciones(id)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
