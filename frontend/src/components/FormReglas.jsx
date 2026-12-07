import { useState } from 'react';
import { COMPONENTES } from '../constants.js';
import ErroresFormulario from './ErroresFormulario.jsx';

const aTexto = (v) => (v === null || v === undefined ? '' : String(v));

/** Fila del formulario a partir de la regla guardada o de los valores sugeridos de la categoría. */
const fila = (c, regla) => ({
  usar: Boolean(regla),
  veces: aTexto(regla ? regla.veces : c.veces),
  limite: regla?.limite ?? c.limite ?? 'min',
  periodo: regla?.periodo ?? c.periodo ?? 'mes',
});

/**
 * Fase 1: reglas de frecuencia de la minuta, una por categoría.
 * Solo muestra las categorías de los componentes que tiene la minuta.
 */
export default function FormReglas({ menu, categorias, onGuardar, onCancelar }) {
  const componentes = [...new Set(menu.tiempos.flatMap((t) => t.componentes))];
  const visibles = categorias.filter((c) => componentes.includes(c.componente));
  const sugeridas = () => Object.fromEntries(visibles.map((c) => [c.id, { ...fila(c, null), usar: c.veces !== null && Boolean(c.limite) }]));

  const [filas, setFilas] = useState(() => {
    if (!menu.reglas.length) return sugeridas();
    const guardadas = Object.fromEntries(menu.reglas.map((r) => [r.categoria_id, r]));
    return Object.fromEntries(visibles.map((c) => [c.id, fila(c, guardadas[c.id])]));
  });
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const cambiar = (id, parcial) => setFilas((f) => ({ ...f, [id]: { ...f[id], ...parcial } }));

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await onGuardar(visibles.filter((c) => filas[c.id].usar).map((c) => ({
        categoria_id: c.id, veces: Number(filas[c.id].veces), limite: filas[c.id].limite, periodo: filas[c.id].periodo,
      })));
    } catch (err) {
      setError(err);
      setGuardando(false);
    }
  }

  if (!visibles.length) {
    return <div className="empty">No hay categorías para los componentes de esta minuta. Créalas en “Categorías”.</div>;
  }

  return (
    <form onSubmit={guardar} className="formulario">
      <div className="row mb">
        <button type="button" className="btn btn-sm" onClick={() => setFilas(sugeridas())}>Usar valores sugeridos</button>
      </div>
      <div className="scroll">
        <table className="tabla-edicion">
          <thead>
            <tr><th>Usar</th><th>Componente</th><th>Categoría</th><th>Veces</th><th>Límite</th><th>Período</th></tr>
          </thead>
          <tbody>
            {visibles.map((c) => {
              const f = filas[c.id];
              return (
                <tr key={c.id}>
                  <td className="col-check">
                    <input type="checkbox" aria-label={`Usar ${c.nombre}`} checked={f.usar} onChange={(e) => cambiar(c.id, { usar: e.target.checked })} />
                  </td>
                  <td>{COMPONENTES[c.componente]}</td>
                  <td>{c.nombre}</td>
                  <td>
                    <input type="number" min="0" step="1" className="numero" aria-label={`Veces de ${c.nombre}`} required={f.usar}
                      disabled={!f.usar} value={f.veces} onChange={(e) => cambiar(c.id, { veces: e.target.value })} />
                  </td>
                  <td>
                    <select aria-label={`Límite de ${c.nombre}`} disabled={!f.usar} value={f.limite} onChange={(e) => cambiar(c.id, { limite: e.target.value })}>
                      <option value="min">Mínimo</option>
                      <option value="max">Máximo</option>
                    </select>
                  </td>
                  <td>
                    <select aria-label={`Período de ${c.nombre}`} disabled={!f.usar} value={f.periodo} onChange={(e) => cambiar(c.id, { periodo: e.target.value })}>
                      <option value="semana">Semana</option>
                      <option value="mes">Mes</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ErroresFormulario error={error} />
      <div className="row mt acciones-form">
        <button type="submit" className="btn primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
