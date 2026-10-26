import { formatoFecha } from '../utils.js';
import { EstadoBadge, ETIQUETAS_TIPO, puedeCancelar, puedeReintentar } from './EstadoImportacion.jsx';

const resultado = (h) => {
  if (h.estado === 'procesando') {
    if (h.cancelacion_solicitada) return 'cancelando…';
    if (h.fase === 'guardando') return `guardando ${h.procesadas} / ${h.total_filas}`;
    if (h.paginas_total) return `leyendo página ${h.paginas_leidas ?? 0} / ${h.paginas_total}`;
    return 'leyendo…';
  }
  if (h.estado === 'fallida' || h.estado === 'cancelada') return h.error;
  if (h.estado === 'completada') {
    return [
      `${h.guardadas ?? h.total_filas ?? 0} guardados`,
      h.eliminadas ? `${h.eliminadas} eliminados` : null,
      h.omitidas ? `${h.omitidas} omitidos` : null,
      h.total_avisos ? `${h.total_avisos} avisos` : null,
    ].filter(Boolean).join(' · ');
  }
  return '';
};

export default function HistorialImportaciones({ importaciones, onReintentar, onCancelar, onEliminar }) {
  if (!importaciones.length) return <div className="empty">Aún no se ha importado ningún archivo.</div>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>#</th><th>Estado</th><th>Tipo</th><th>Lista</th><th>Modo</th>
            <th>Archivo</th><th>Resultado</th><th>Fecha</th><th />
          </tr>
        </thead>
        <tbody>
          {importaciones.map((h) => (
            <tr key={h.id}>
              <td className="num">{h.id}</td>
              <td><EstadoBadge estado={h.estado} /></td>
              <td>{ETIQUETAS_TIPO[h.tipo] ?? h.tipo}</td>
              <td>{h.lista_nombre ?? '—'}</td>
              <td>{h.lista_id || h.tipo !== 'recetas' ? h.modo : '—'}</td>
              <td>{h.nombre_archivo}</td>
              <td className="resultado">{resultado(h)}</td>
              <td>{formatoFecha(h.creado_en)}</td>
              <td>
                {puedeCancelar(h) && onCancelar && (
                  <button className="btn btn-sm danger" onClick={() => onCancelar(h.id)}>Cancelar</button>
                )}
                <div className="acciones">
                  {puedeReintentar(h) && onReintentar && (
                    <button className="btn btn-sm" onClick={() => onReintentar(h.id)}>Reintentar</button>
                  )}
                  {!puedeCancelar(h) && h.estado !== 'procesando' && onEliminar && (
                    <button className="btn btn-sm" onClick={() => onEliminar(h.id)} title="Quita la importación del historial; los datos importados se conservan">
                      Quitar
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
