import { useState } from 'react';
import { COMPONENTES } from '../constants.js';
import ErroresFormulario from './ErroresFormulario.jsx';
import { IconoBasura } from './Iconos.jsx';

const aTexto = (v) => (v === null || v === undefined ? '' : String(v));
const nombresComponentes = (c) => c.componentes.map((x) => COMPONENTES[x]).join(', ');

/** Regla nueva con los valores sugeridos de la categoría. */
const sugerida = (c) => ({
  categoria_id: c.id, veces: aTexto(c.veces ?? 1), limite: c.limite ?? 'min', periodo: c.periodo ?? 'mes',
});

/**
 * Fase 1: reglas de frecuencia de la minuta. Se agregan y se borran una por una.
 * Solo se ofrecen las categorías de los componentes que tiene la minuta.
 */
export default function FormReglas({ menu, categorias, onGuardar, onCancelar }) {
  const componentes = [...new Set(menu.tiempos.flatMap((t) => t.componentes))];
  const disponibles = categorias.filter((c) => c.componentes.some((x) => componentes.includes(x)));
  const porId = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const conSugerencia = () => disponibles.filter((c) => c.veces !== null && c.limite).map(sugerida);

  // Sin reglas por defecto: se agregan una por una o con "Usar valores sugeridos"
  const [reglas, setReglas] = useState(() =>
    menu.reglas.filter((r) => porId[r.categoria_id]).map((r) => ({ ...r, veces: aTexto(r.veces) })));
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const usadas = new Set(reglas.map((r) => r.categoria_id));
  const sinUsar = disponibles.filter((c) => !usadas.has(c.id));
  const cambiar = (id, parcial) => setReglas((rs) => rs.map((r) => (r.categoria_id === id ? { ...r, ...parcial } : r)));
  const borrar = (id) => setReglas((rs) => rs.filter((r) => r.categoria_id !== id));
  const agregar = (id) => { if (id) setReglas((rs) => [...rs, sugerida(porId[Number(id)])]); };

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await onGuardar(reglas.map((r) => ({ categoria_id: r.categoria_id, veces: Number(r.veces), limite: r.limite, periodo: r.periodo })));
    } catch (err) {
      setError(err);
      setGuardando(false);
    }
  }

  if (!disponibles.length) {
    return <div className="empty">No hay categorías para los componentes de esta minuta. Créalas en “Categorías”.</div>;
  }

  return (
    <form onSubmit={guardar} className="formulario">
      <div className="row mb">
        <button type="button" className="btn btn-sm" onClick={() => setReglas(conSugerencia())}>Usar valores sugeridos</button>
        <span className="count">{reglas.length} reglas</span>
      </div>
      {reglas.length > 0 ? (
        <div className="scroll">
          <table className="tabla-edicion">
            <thead>
              <tr><th>Componentes</th><th>Categoría</th><th>Veces</th><th>Límite</th><th>Período</th><th className="col-acciones" /></tr>
            </thead>
            <tbody>
              {reglas.map((r) => {
                const c = porId[r.categoria_id];
                return (
                  <tr key={r.categoria_id}>
                    <td>{nombresComponentes(c)}</td>
                    <td>{c.nombre}</td>
                    <td>
                      <input type="number" min="0" step="1" className="numero" aria-label={`Veces de ${c.nombre}`} required
                        value={r.veces} onChange={(e) => cambiar(r.categoria_id, { veces: e.target.value })} />
                    </td>
                    <td>
                      <select aria-label={`Límite de ${c.nombre}`} value={r.limite} onChange={(e) => cambiar(r.categoria_id, { limite: e.target.value })}>
                        <option value="min">Mínimo</option>
                        <option value="max">Máximo</option>
                      </select>
                    </td>
                    <td>
                      <select aria-label={`Período de ${c.nombre}`} value={r.periodo} onChange={(e) => cambiar(r.categoria_id, { periodo: e.target.value })}>
                        <option value="semana">Semana</option>
                        <option value="mes">Mes</option>
                      </select>
                    </td>
                    <td className="col-acciones">
                      <button type="button" className="btn btn-sm btn-icono danger" title="Borrar regla" aria-label={`Borrar regla de ${c.nombre}`}
                        onClick={() => borrar(r.categoria_id)}>
                        <IconoBasura />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">Sin reglas. Agrega una abajo o usa los valores sugeridos.</div>
      )}
      {sinUsar.length > 0 && (
        <div className="row mt">
          <select aria-label="Agregar regla" value="" onChange={(e) => agregar(e.target.value)}>
            <option value="">+ Agregar regla…</option>
            {sinUsar.map((c) => <option key={c.id} value={c.id}>{c.nombre} ({nombresComponentes(c)})</option>)}
          </select>
        </div>
      )}
      <ErroresFormulario error={error} />
      <div className="row mt acciones-form">
        <button type="submit" className="btn primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
