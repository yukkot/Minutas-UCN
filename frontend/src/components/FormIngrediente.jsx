import { useState } from 'react';
import { api } from '../api/client.js';
import ErroresFormulario from './ErroresFormulario.jsx';

const aTexto = (v) => (v === null || v === undefined ? '' : String(v));

/** Formulario para crear o editar un alimento (mismas reglas que el Excel; las valida el backend). */
export default function FormIngrediente({ ingrediente, listas, nutrientes, listaPorDefecto, onGuardado, onCancelar }) {
  const [datos, setDatos] = useState(() => ({
    lista_id: aTexto(ingrediente?.lista_id ?? listaPorDefecto ?? listas[0]?.id),
    codigo: aTexto(ingrediente?.codigo),
    nombre: aTexto(ingrediente?.nombre),
    fuente: aTexto(ingrediente?.fuente),
    porcion_g: aTexto(ingrediente ? Number(ingrediente.porcion_g) : 100),
    nutrientes: Object.fromEntries(nutrientes.map((n) => [n.clave, aTexto(ingrediente?.nutrientes?.[n.clave])])),
  }));
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }));
  const cambiarNutriente = (clave) => (e) =>
    setDatos((d) => ({ ...d, nutrientes: { ...d.nutrientes, [clave]: e.target.value } }));

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const cuerpo = { ...datos, lista_id: Number(datos.lista_id) };
      const resultado = ingrediente
        ? await api.ingredientes.actualizar(ingrediente.id, cuerpo)
        : await api.ingredientes.crear(cuerpo);
      onGuardado(resultado);
    } catch (err) {
      setError(err);
    } finally {
      setGuardando(false);
    }
  }

  const obligatorio = <span className="obligatorio" aria-hidden="true">*</span>;

  return (
    <form onSubmit={guardar} className="formulario">
      <div className="grid-campos">
        <label className="campo"><span>Lista {obligatorio}</span>
          <select value={datos.lista_id} onChange={cambiar('lista_id')} required>
            {listas.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
          </select>
        </label>
        <label className="campo"><span>Código {obligatorio}</span>
          <input type="number" min="1" step="1" value={datos.codigo} onChange={cambiar('codigo')} required />
        </label>
        <label className="campo campo-ancho"><span>Nombre {obligatorio}</span>
          <input type="text" value={datos.nombre} onChange={cambiar('nombre')} required maxLength={200} />
        </label>
        <label className="campo"><span>Tabla de composición {obligatorio}</span>
          <input type="text" value={datos.fuente} onChange={cambiar('fuente')} required placeholder="Ej: TCA - 2018" />
        </label>
        <label className="campo"><span>Porción (g) {obligatorio}</span>
          <input type="text" inputMode="decimal" value={datos.porcion_g} onChange={cambiar('porcion_g')} required />
        </label>
      </div>

      <h3>Nutrientes por porción</h3>
      <p className="hint">Usa coma o punto para decimales. Los marcados con * son obligatorios.</p>
      <div className="grid-nutrientes">
        {nutrientes.map((n) => (
          <label key={n.clave} className="campo">
            <span>{n.etiqueta}{n.unidad ? ` (${n.unidad})` : ''} {n.obligatorio && obligatorio}</span>
            <input
              type="text" inputMode="decimal" value={datos.nutrientes[n.clave]}
              onChange={cambiarNutriente(n.clave)} required={n.obligatorio}
            />
          </label>
        ))}
      </div>

      <ErroresFormulario error={error} />
      <div className="row mt acciones-form">
        <button type="submit" className="btn primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
