import { Fragment, useState } from 'react';
import { api } from '../api/client.js';
import DataTable from './DataTable.jsx';
import { formatoNumero } from '../utils.js';

const porcion = (r) => (r.porcion_cantidad === null ? '' : `${formatoNumero(r.porcion_cantidad)} ${r.porcion_unidad ?? ''}`);

const filaIngrediente = (i) => ({
  '#': i.orden,
  Código: i.producto_codigo ?? '',
  Producto: i.producto_nombre,
  Cantidad: `${formatoNumero(i.cantidad)} ${i.unidad}`,
  'Aprov. cocción (%)': formatoNumero(i.aprovechamiento_coccion_pct),
  'Aprov. limpieza (%)': formatoNumero(i.aprovechamiento_limpieza_pct),
  'Pérdida descong. (%)': formatoNumero(i.perdida_descongelacion_pct),
  Tiempo: i.tiempo_descongelacion ?? '',
  'Cantidad req.': `${formatoNumero(i.cantidad_requerida)} ${i.unidad_requerida ?? ''}`,
});

/**
 * Tabla de recetas; cada fila se puede abrir para ver sus ingredientes.
 * Con "seleccionados" agrega casillas, y con onEditar / onEliminar los botones de cada fila.
 */
export default function TablaRecetas({ recetas, mostrarLista, vacio, seleccionados, onAlternar, onAlternarTodos, onEditar, onEliminar }) {
  const [abierta, setAbierta] = useState(null);
  const [detalles, setDetalles] = useState({});

  async function alternarDetalle(id) {
    if (abierta === id) { setAbierta(null); return; }
    setAbierta(id);
    if (!detalles[id]) {
      try {
        const d = await api.recetas.obtener(id);
        setDetalles((prev) => ({ ...prev, [id]: d }));
      } catch (e) {
        setDetalles((prev) => ({ ...prev, [id]: { error: e.message } }));
      }
    }
  }

  if (!recetas.length) return <div className="empty">{vacio}</div>;
  const conSeleccion = Boolean(seleccionados);
  const todos = conSeleccion && recetas.every((r) => seleccionados.has(r.id));
  const columnas = 5 + (mostrarLista ? 1 : 0) + (conSeleccion ? 1 : 0);

  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {conSeleccion && (
              <th className="col-check">
                <input type="checkbox" aria-label="Seleccionar todas las de esta página" checked={todos} onChange={onAlternarTodos} />
              </th>
            )}
            {mostrarLista && <th>Lista</th>}
            <th>Código</th><th>Nombre</th><th>Porción</th><th>Ingredientes</th><th className="col-acciones">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {recetas.map((r) => (
            <Fragment key={r.id}>
              <tr className={abierta === r.id || seleccionados?.has(r.id) ? 'fila-abierta' : undefined}>
                {conSeleccion && (
                  <td className="col-check">
                    <input type="checkbox" aria-label={`Seleccionar ${r.nombre}`} checked={seleccionados.has(r.id)} onChange={() => onAlternar(r.id)} />
                  </td>
                )}
                {mostrarLista && <td>{r.lista_nombre ?? 'Sin lista'}</td>}
                <td>{r.codigo ?? '—'}</td>
                <td>{r.nombre}</td>
                <td>{porcion(r)}</td>
                <td className="num">{r.sin_receta ? <span className="badge">sin receta</span> : r.total_ingredientes}</td>
                <td className="col-acciones">
                  <div className="acciones">
                    {r.total_ingredientes > 0 && (
                      <button className="btn btn-sm" aria-expanded={abierta === r.id} onClick={() => alternarDetalle(r.id)}>
                        {abierta === r.id ? 'Ocultar' : 'Ver'}
                      </button>
                    )}
                    {onEditar && <button className="btn btn-sm" onClick={() => onEditar(r)}>Editar</button>}
                    {onEliminar && <button className="btn btn-sm danger" onClick={() => onEliminar(r)}>Eliminar</button>}
                  </div>
                </td>
              </tr>
              {abierta === r.id && (
                <tr className="detalle-receta">
                  <td colSpan={columnas}>
                    {!detalles[r.id] && <p className="hint">Cargando…</p>}
                    {detalles[r.id]?.error && <p className="msg err">{detalles[r.id].error}</p>}
                    {detalles[r.id]?.ingredientes && (
                      <>
                        <p className="hint">{r.pagina && `Página ${r.pagina} del PDF · `}Cantidades por persona</p>
                        <DataTable filas={detalles[r.id].ingredientes.map(filaIngrediente)} />
                      </>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
