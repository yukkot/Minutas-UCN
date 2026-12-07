/** Rueda de carga mientras llegan los datos. */
export default function Cargando({ texto = 'Cargando…' }) {
  return (
    <div className="cargando" role="status">
      <span className="rueda" aria-hidden="true" />
      {texto}
    </div>
  );
}
