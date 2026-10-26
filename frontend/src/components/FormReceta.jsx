import { useState } from 'react';
import { api } from '../api/client.js';
import { TIEMPOS } from '../constants.js';
import ErroresFormulario from './ErroresFormulario.jsx';

const aTexto = (v) => (v === null || v === undefined ? '' : String(v));
let contador = 0;
const nuevaClave = () => `l${++contador}`;

// Los porcentajes y el tiempo de descongelación no se editan aquí, pero se conservan al guardar
const lineaDesde = (i) => ({
  ...i,
  _k: nuevaClave(),
  producto_codigo: aTexto(i.producto_codigo),
  producto_nombre: aTexto(i.producto_nombre),
  cantidad: aTexto(i.cantidad),
  unidad: aTexto(i.unidad),
  cantidad_requerida: aTexto(i.cantidad_requerida),
});
const lineaVacia = () => lineaDesde({ unidad: 'KG' });

/** Formulario para crear o editar una receta con sus ingredientes. */
export default function FormReceta({ receta, listas, listaPorDefecto, onGuardado, onCancelar }) {
  const [datos, setDatos] = useState(() => ({
    lista_id: aTexto(receta ? receta.lista_id : (listaPorDefecto ?? listas[0]?.id ?? '')),
    codigo: aTexto(receta?.codigo),
    nombre: aTexto(receta?.nombre),
    tipo: aTexto(receta?.tipo),
    porcion_cantidad: aTexto(receta?.porcion_cantidad),
    porcion_unidad: aTexto(receta?.porcion_unidad ?? 'KG'),
    medida_casera: aTexto(receta?.medida_casera),
  }));
  const [lineas, setLineas] = useState(() => (receta?.ingredientes?.length ? receta.ingredientes.map(lineaDesde) : [lineaVacia()]));
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }));
  const cambiarLinea = (k, campo) => (e) =>
    setLineas((ls) => ls.map((l) => (l._k === k ? { ...l, [campo]: e.target.value } : l)));
  const quitarLinea = (k) => setLineas((ls) => ls.filter((l) => l._k !== k));
  const mover = (indice, delta) => setLineas((ls) => {
    const nuevo = [...ls];
    const [l] = nuevo.splice(indice, 1);
    nuevo.splice(indice + delta, 0, l);
    return nuevo;
  });

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const cuerpo = {
        ...datos,
        lista_id: datos.lista_id === '' ? null : Number(datos.lista_id),
        sin_receta: receta?.sin_receta ?? false,
        // Filas totalmente vacías se ignoran
        ingredientes: lineas
          .filter((l) => l.producto_nombre.trim() || l.cantidad.trim() || l.producto_codigo.trim())
          .map(({ _k, id, receta_id, orden, ...l }) => l),
      };
      const resultado = receta ? await api.recetas.actualizar(receta.id, cuerpo) : await api.recetas.crear(cuerpo);
      onGuardado(resultado);
    } catch (err) {
      setError(err);
    } finally {
      setGuardando(false);
    }
  }

  const tiempos = TIEMPOS.map((t) => t.id);
  const conLista = datos.lista_id !== '';
  const obligatorio = <span className="obligatorio" aria-hidden="true">*</span>;

  return (
    <form onSubmit={guardar} className="formulario">
      <div className="grid-campos">
        <label className="campo"><span>Lista</span>
          <select value={datos.lista_id} onChange={cambiar('lista_id')}>
            <option value="">Sin lista</option>
            {listas.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
          </select>
        </label>
        <label className="campo"><span>Código {conLista && obligatorio}</span>
          <input type="text" value={datos.codigo} onChange={cambiar('codigo')} required={conLista} placeholder="Ej: 01.01.01.0000" />
        </label>
        <label className="campo campo-ancho"><span>Nombre del plato {obligatorio}</span>
          <input type="text" value={datos.nombre} onChange={cambiar('nombre')} required maxLength={200} />
        </label>
        <label className="campo"><span>Tiempo de comida</span>
          <select value={datos.tipo} onChange={cambiar('tipo')}>
            <option value="">—</option>
            {TIEMPOS.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            {datos.tipo && !tiempos.includes(datos.tipo) && <option value={datos.tipo}>{datos.tipo}</option>}
          </select>
        </label>
        <label className="campo"><span>Cantidad por persona</span>
          <span className="row campo-unidad">
            <input type="text" inputMode="decimal" value={datos.porcion_cantidad} onChange={cambiar('porcion_cantidad')} aria-label="Cantidad por persona" />
            <input type="text" value={datos.porcion_unidad} onChange={cambiar('porcion_unidad')} aria-label="Unidad de la porción" className="unidad" />
          </span>
        </label>
        <label className="campo"><span>Medida casera</span>
          <input type="text" value={datos.medida_casera} onChange={cambiar('medida_casera')} />
        </label>
      </div>

      <h3>Ingredientes <span className="count">({lineas.length}) · cantidades por persona</span></h3>
      <div className="scroll">
        <table className="tabla-edicion">
          <thead>
            <tr><th>#</th><th>Código</th><th>Producto *</th><th>Cantidad *</th><th>Unidad *</th><th>Cant. req.</th><th /></tr>
          </thead>
          <tbody>
            {lineas.map((l, i) => (
              <tr key={l._k}>
                <td className="num">{i + 1}</td>
                <td><input type="text" value={l.producto_codigo} onChange={cambiarLinea(l._k, 'producto_codigo')} aria-label={`Código del ingrediente ${i + 1}`} /></td>
                <td><input type="text" value={l.producto_nombre} onChange={cambiarLinea(l._k, 'producto_nombre')} aria-label={`Producto ${i + 1}`} className="producto" /></td>
                <td><input type="text" inputMode="decimal" value={l.cantidad} onChange={cambiarLinea(l._k, 'cantidad')} aria-label={`Cantidad ${i + 1}`} className="numero" /></td>
                <td><input type="text" value={l.unidad} onChange={cambiarLinea(l._k, 'unidad')} aria-label={`Unidad ${i + 1}`} className="unidad" /></td>
                <td><input type="text" inputMode="decimal" value={l.cantidad_requerida} onChange={cambiarLinea(l._k, 'cantidad_requerida')} aria-label={`Cantidad requerida ${i + 1}`} className="numero" placeholder="= cantidad" /></td>
                <td>
                  <div className="acciones">
                    <button type="button" className="btn btn-sm" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir ingrediente ${i + 1}`}>↑</button>
                    <button type="button" className="btn btn-sm" onClick={() => mover(i, 1)} disabled={i === lineas.length - 1} aria-label={`Bajar ingrediente ${i + 1}`}>↓</button>
                    <button type="button" className="btn btn-sm danger" onClick={() => quitarLinea(l._k)}>Quitar</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-sm mt" onClick={() => setLineas((ls) => [...ls, lineaVacia()])}>+ Agregar ingrediente</button>

      <ErroresFormulario error={error} />
      <div className="row mt acciones-form">
        <button type="submit" className="btn primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
