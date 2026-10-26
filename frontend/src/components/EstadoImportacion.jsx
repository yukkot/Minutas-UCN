import { useRef } from 'react';
import { formatoDuracion } from '../utils.js';

const ETIQUETAS = {
  pendiente: 'En cola',
  procesando: 'Procesando',
  completada: 'Completada',
  fallida: 'Fallida',
  cancelada: 'Cancelada',
};

export const ETIQUETAS_TIPO = {
  ingredientes: 'Ingredientes (Excel)',
  recetas_pdf: 'Recetas (PDF)',
  recetas: 'Recetas (Excel)',
};

const UNIDAD = { ingredientes: 'alimentos', recetas_pdf: 'recetas', recetas: 'recetas' };

const usaListas = (tipo) => tipo === 'ingredientes' || tipo === 'recetas_pdf';
export const puedeReintentar = (i) => i.estado === 'fallida' && i.conserva_archivo && (!usaListas(i.tipo) || i.lista_id);
export const puedeCancelar = (i) => (i.estado === 'pendiente' || i.estado === 'procesando') && !i.cancelacion_solicitada;

export function EstadoBadge({ estado }) {
  return <span className={`badge badge-${estado}`}>{ETIQUETAS[estado] ?? estado}</span>;
}

/**
 * Estima el tiempo restante con la velocidad observada desde que empezó la fase actual
 * (se calcula con el reloj del navegador entre sondeos, así no depende de la hora del servidor).
 */
function useTiempoRestante(clave, avance, total) {
  const ref = useRef(null);
  const ahora = Date.now();
  if (!ref.current || ref.current.clave !== clave || avance < ref.current.avance) {
    ref.current = { clave, t: ahora, avance };
    return null;
  }
  const hecho = avance - ref.current.avance;
  const segundos = (ahora - ref.current.t) / 1000;
  if (hecho <= 0 || segundos < 1.5 || !total) return null;
  return ((total - avance) / hecho) * segundos;
}

function Barra({ actual, total }) {
  const pct = total ? Math.min(100, Math.round((actual / total) * 100)) : null;
  return (
    <div className={`barra${pct === null ? ' indeterminada' : ''}`} role="progressbar"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
      <div style={pct === null ? undefined : { width: `${pct}%` }} />
    </div>
  );
}

/** Tarjeta con el avance de una importación (la página la actualiza por sondeo). */
export function ProgresoImportacion({ importacion: imp, onReintentar, onCancelar }) {
  const { estado, fase } = imp;
  const leyendoPaginas = fase === 'leyendo' && imp.paginas_total;
  const actual = fase === 'guardando' ? imp.procesadas ?? 0 : imp.paginas_leidas ?? 0;
  const total = fase === 'guardando' ? imp.total_filas : imp.paginas_total;
  const restante = useTiempoRestante(`${imp.id}-${fase}`, actual, total);
  const transcurrido = imp.iniciado_en ? (new Date(imp.servidor_ahora) - new Date(imp.iniciado_en)) / 1000 : null;
  const unidad = UNIDAD[imp.tipo] ?? 'filas';

  return (
    <div className="progreso" role="status" aria-live="polite">
      <div className="row">
        <strong>Importación #{imp.id}</strong>
        <EstadoBadge estado={estado} />
        <span className="count">
          {imp.nombre_archivo}
          {imp.lista_nombre && ` → lista “${imp.lista_nombre}” (${imp.modo})`}
        </span>
      </div>

      {estado === 'pendiente' && <p className="hint">En cola: se procesará en cuanto un worker esté libre.</p>}

      {estado === 'procesando' && (
        <>
          {fase === 'guardando' ? (
            <>
              <Barra actual={actual} total={total} />
              <p className="hint">Guardando: {actual} de {total} {unidad}</p>
            </>
          ) : leyendoPaginas ? (
            <>
              <Barra actual={actual} total={total} />
              <p className="hint">Leyendo el PDF: página {actual} de {total}</p>
            </>
          ) : (
            <>
              <Barra actual={0} total={null} />
              <p className="hint">Leyendo el archivo…</p>
            </>
          )}
          <p className="hint">
            {transcurrido !== null && `Lleva ${formatoDuracion(transcurrido).replace('~', '')}`}
            {restante !== null && ` · quedan ${formatoDuracion(restante)} en esta etapa`}
            {' · '}Puedes salir de esta página: la importación sigue en segundo plano.
          </p>
          {imp.cancelacion_solicitada && <p className="msg">Cancelando… se deshará todo lo procesado.</p>}
        </>
      )}

      {estado === 'completada' && (
        <p>
          {imp.guardadas} {unidad} guardados
          {imp.eliminadas ? `, ${imp.eliminadas} eliminados de la lista` : ''}
          {imp.omitidas ? `, ${imp.omitidas} omitidos` : ''}
          {imp.total_avisos ? ` · ${imp.total_avisos} avisos` : ''}
          {imp.paginas_total ? ` · ${imp.paginas_total} páginas leídas` : ''}.
        </p>
      )}

      {estado === 'cancelada' && <p>Importación cancelada. La lista quedó como estaba antes de importar.</p>}

      {estado === 'fallida' && (
        <>
          <p className="msg err">{imp.error}</p>
          {imp.error_detalle && <pre className="detalle">{JSON.stringify(imp.error_detalle, null, 2)}</pre>}
        </>
      )}

      <div className="row mt">
        {puedeCancelar(imp) && onCancelar && (
          <button className="btn danger" onClick={() => onCancelar(imp.id)}>Cancelar importación</button>
        )}
        {puedeReintentar(imp) && onReintentar && (
          <button className="btn" onClick={() => onReintentar(imp.id)}>Reintentar</button>
        )}
      </div>
    </div>
  );
}
