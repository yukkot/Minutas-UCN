import { Link } from 'react-router';
import { api } from '../api/client.js';
import { formatoFecha } from '../utils.js';

// Por tipo de lista: qué contiene y con qué tipo de importación se actualiza
const CONFIG = {
  ingredientes: { elementos: 'alimentos', importar: 'ingredientes', origen: 'un Excel de ingredientes' },
  recetas: { elementos: 'recetas', importar: 'recetas_pdf', origen: 'un PDF de recetas' },
};

/**
 * Tabla de listas de un tipo con sus acciones (ver, actualizar, renombrar, eliminar).
 * onCambio(mensaje) se llama después de renombrar o eliminar para que la página recargue.
 */
export default function GestionListas({ tipo, listas, seleccionada, onElegir, onCambio }) {
  const { elementos, importar, origen } = CONFIG[tipo];

  async function crear() {
    const nombre = window.prompt(`Nombre de la nueva lista de ${tipo}`);
    if (!nombre?.trim()) return;
    try {
      const lista = await api.listas.crear({ tipo, nombre: nombre.trim() });
      onElegir(String(lista.id));
      onCambio({ texto: `Lista “${lista.nombre}” creada. Agrega ${elementos} a mano o actualízala con ${origen}.` });
    } catch (e) {
      onCambio({ error: true, texto: e.message });
    }
  }

  async function renombrar(lista) {
    const nombre = window.prompt('Nuevo nombre de la lista', lista.nombre);
    if (!nombre || nombre.trim() === lista.nombre) return;
    try {
      await api.listas.actualizar(lista.id, { nombre: nombre.trim() });
      onCambio({ texto: 'Lista renombrada.' });
    } catch (e) {
      onCambio({ error: true, texto: e.message });
    }
  }

  async function eliminar(lista) {
    const extra = tipo === 'recetas' ? '\n\nLas recetas también se quitarán de los menús donde estén asignadas.' : '';
    const enCurso = lista.importaciones_activas
      ? `\n\nTiene ${lista.importaciones_activas} importación(es) en curso: se cancelarán.` : '';
    const ok = window.confirm(
      `¿Eliminar la lista “${lista.nombre}” y sus ${lista.total_items} ${elementos}? Esta acción no se puede deshacer.${extra}${enCurso}`,
    );
    if (!ok) return;
    try {
      const r = await api.listas.eliminar(lista.id);
      if (String(lista.id) === String(seleccionada)) onElegir('');
      onCambio({ texto: `Lista “${r.nombre}” eliminada (${r.elementos_eliminados} ${elementos}).` });
    } catch (e) {
      onCambio({ error: true, texto: e.message });
    }
  }

  // Título y botón en la misma línea
  const encabezado = (
    <div className="row seccion">
      <h2>Listas de {tipo} <span className="count">({listas.length})</span></h2>
      <button className="btn btn-sm" onClick={crear}>+ Nueva lista vacía</button>
    </div>
  );

  if (!listas.length) {
    return (
      <>
        {encabezado}
        <div className="empty">Aún no hay listas. Se crean al importar {origen} desde “Cargar datos”, o puedes crear una vacía.</div>
      </>
    );
  }

  return (
    <>
    {encabezado}
    <div className="scroll listas">
      <table>
        <thead>
          <tr><th>Lista</th><th>{elementos[0].toUpperCase() + elementos.slice(1)}</th><th>Actualizada</th><th>Acciones</th></tr>
        </thead>
        <tbody>
          {listas.map((l) => {
            const activa = String(l.id) === String(seleccionada);
            return (
              <tr key={l.id} className={activa ? 'fila-abierta' : undefined}>
                <td>
                  {l.nombre}
                  {l.importaciones_activas > 0 && <span className="badge badge-procesando">importando</span>}
                </td>
                <td className="num">{l.total_items}</td>
                <td>{formatoFecha(l.actualizado_en)}</td>
                <td>
                  <div className="acciones">
                    <button className="btn btn-sm" aria-pressed={activa} onClick={() => onElegir(activa ? '' : String(l.id))}>
                      {activa ? 'Ver todas' : 'Ver'}
                    </button>
                    <Link className="btn btn-sm" to={`/cargar?tipo=${importar}&lista=${l.id}`}>Actualizar</Link>
                    <button className="btn btn-sm" onClick={() => renombrar(l)}>Renombrar</button>
                    <button className="btn btn-sm danger" onClick={() => eliminar(l)}>Eliminar</button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}
