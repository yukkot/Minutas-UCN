import { useState } from 'react';
import { api } from '../api/client.js';
import ErroresFormulario from './ErroresFormulario.jsx';

/**
 * Corrige a mano en qué categorías está una receta (solo las del componente donde se puso).
 * Cada cambio se guarda al tiro y queda para todas las minutas. onCambio(categoriaId, valor) actualiza la pantalla.
 */
export default function CorregirCategorias({ receta, componente, categorias, asignaciones, onCambio }) {
  const [error, setError] = useState(null);
  const delComponente = categorias.filter((c) => c.componentes.includes(componente));
  const actuales = new Set(asignaciones.categorias[receta.id] ?? []);
  const corregidas = asignaciones.corregidas[receta.id] ?? {};

  async function cambiar(categoriaId, valor) {
    setError(null);
    try {
      await api.categorias.corregir(categoriaId, receta.id, valor);
      await onCambio(categoriaId, valor);
    } catch (err) {
      setError(err);
    }
  }

  if (!delComponente.length) return <div className="empty">No hay categorías para este componente.</div>;

  return (
    <div className="formulario">
      <p className="hint">{receta.nombre}</p>
      <ul className="lista-correccion">
        {delComponente.map((c) => (
          <li key={c.id}>
            <label className="opcion">
              <input type="checkbox" checked={actuales.has(c.id)} onChange={(e) => cambiar(c.id, e.target.checked)} />
              {c.nombre}
            </label>
            {c.id in corregidas && (
              <button type="button" className="btn btn-sm" onClick={() => cambiar(c.id, null)}>Según palabras clave</button>
            )}
          </li>
        ))}
      </ul>
      <ErroresFormulario error={error} />
    </div>
  );
}
