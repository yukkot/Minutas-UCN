import { useEffect, useRef } from 'react';

/**
 * Ventana modal accesible basada en <dialog>: atrapa el foco, se cierra con Esc
 * y devuelve el foco al elemento que la abrió.
 */
export default function Modal({ titulo, abierto, onCerrar, children, ancho = 'normal' }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal();
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      className={`modal modal-${ancho}`}
      aria-labelledby="modal-titulo"
      onCancel={(e) => { e.preventDefault(); onCerrar(); }}
    >
      {abierto && (
        <>
          <div className="modal-cabecera">
            <h2 id="modal-titulo">{titulo}</h2>
            <button type="button" className="btn btn-sm" onClick={onCerrar} aria-label="Cerrar">✕</button>
          </div>
          <div className="modal-cuerpo">{children}</div>
        </>
      )}
    </dialog>
  );
}
