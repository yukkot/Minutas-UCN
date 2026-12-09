import { useState } from 'react';
import { COMPONENTES } from '../constants.js';
import ErroresFormulario from './ErroresFormulario.jsx';

const aTexto = (v) => (v === null || v === undefined ? '' : String(v));

/** Crear o editar una categoría: nombre, componentes donde cuenta, palabras clave y valores sugeridos para las reglas. */
export default function FormCategoria({ categoria, onGuardar, onCancelar }) {
  const [datos, setDatos] = useState(() => ({
    nombre: categoria?.nombre ?? '',
    componentes: categoria?.componentes ?? ['principal'],
    palabras: (categoria?.palabras ?? []).join(', '),
    excluir: (categoria?.excluir ?? []).join(', '),
    buscar_en: categoria?.buscar_en ?? 'nombre',
    veces: aTexto(categoria?.veces),
    limite: categoria?.limite ?? '',
    periodo: categoria?.periodo ?? 'mes',
  }));
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }));
  const alternarComponente = (id) => setDatos((d) => ({
    ...d, componentes: d.componentes.includes(id) ? d.componentes.filter((x) => x !== id) : [...d.componentes, id],
  }));

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await onGuardar(datos);
    } catch (err) {
      setError(err);
      setGuardando(false);
    }
  }

  const obligatorio = <span className="obligatorio" aria-hidden="true">*</span>;

  return (
    <form onSubmit={guardar} className="formulario">
      <div className="grid-campos">
        <label className="campo campo-ancho"><span>Nombre {obligatorio}</span>
          <input type="text" value={datos.nombre} onChange={cambiar('nombre')} required maxLength={120} />
        </label>
        <label className="campo"><span>Buscar en</span>
          <select value={datos.buscar_en} onChange={cambiar('buscar_en')}>
            <option value="nombre">Nombre de la receta</option>
            <option value="ingredientes">Ingredientes</option>
            <option value="ambos">Ambos</option>
          </select>
        </label>
        <label className="campo campo-ancho"><span>Palabras clave (separadas por coma)</span>
          <input type="text" value={datos.palabras} onChange={cambiar('palabras')} placeholder="Ej: poroto, lenteja · PAN+PALTA = deben estar las dos" />
        </label>
        <label className="campo campo-ancho"><span>Excluir si contiene</span>
          <input type="text" value={datos.excluir} onChange={cambiar('excluir')} placeholder="Ej: poroto verde" />
        </label>
      </div>

      <h3>Cuenta en {obligatorio}</h3>
      <div className="row">
        {Object.entries(COMPONENTES).map(([id, nombre]) => (
          <label key={id} className="opcion">
            <input type="checkbox" checked={datos.componentes.includes(id)} onChange={() => alternarComponente(id)} />
            {nombre}
          </label>
        ))}
      </div>

      <h3>Valor sugerido para las reglas</h3>
      <div className="grid-campos">
        <label className="campo"><span>Veces</span>
          <input type="number" min="0" step="1" value={datos.veces} onChange={cambiar('veces')} />
        </label>
        <label className="campo"><span>Límite</span>
          <select value={datos.limite} onChange={cambiar('limite')}>
            <option value="">—</option>
            <option value="min">Mínimo</option>
            <option value="max">Máximo</option>
          </select>
        </label>
        <label className="campo"><span>Período</span>
          <select value={datos.periodo} onChange={cambiar('periodo')}>
            <option value="semana">Semana</option>
            <option value="mes">Mes</option>
          </select>
        </label>
      </div>

      <ErroresFormulario error={error} />
      <div className="row mt acciones-form">
        <button type="submit" className="btn primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
