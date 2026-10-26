/** Muestra el error de un formulario y, si el backend los envía, el detalle campo por campo. */
export default function ErroresFormulario({ error }) {
  if (!error) return null;
  return (
    <div className="msg err" role="alert">
      {error.message}
      {error.details?.errores?.length > 0 && (
        <ul className="lista-errores">{error.details.errores.map((e) => <li key={e}>{e}</li>)}</ul>
      )}
    </div>
  );
}
