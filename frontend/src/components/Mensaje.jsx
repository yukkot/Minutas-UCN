export default function Mensaje({ mensaje }) {
  if (!mensaje) return null;
  return (
    <div className={`msg${mensaje.error ? ' err' : ''}`} role="status">
      {mensaje.texto}
    </div>
  );
}
