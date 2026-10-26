/** Barra que aparece cuando hay filas marcadas, con la acción de eliminarlas. */
export default function BarraSeleccion({ cantidad, elementos, onEliminar, onLimpiar }) {
  if (!cantidad) return null;
  return (
    <div className="barra-seleccion" role="region" aria-label="Selección">
      <strong>{cantidad} {elementos} seleccionados</strong>
      <button className="btn btn-sm danger" onClick={onEliminar}>Eliminar seleccionados</button>
      <button className="btn btn-sm" onClick={onLimpiar}>Quitar selección</button>
    </div>
  );
}
