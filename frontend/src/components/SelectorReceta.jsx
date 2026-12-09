import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buscarRecetas } from '../busqueda.js';

const MAX_VISIBLES = 80;

/** "Recetas Cliente" -> "RC" */
const iniciales = (nombre) => nombre.split(/\s+/).filter(Boolean).map((p) => p[0].toUpperCase()).join('');
const conLista = (r) => `${r.nombre}${r.lista_nombre ? ` [${iniciales(r.lista_nombre)}]` : ''}`;

/**
 * Casilla de la grilla: muestra la receta elegida y, al hacer clic, un buscador.
 * Las recetas sugeridas (con categoría de este componente) salen primero.
 */
export default function SelectorReceta({
  valor, recetas, porId, sugeridas, etiqueta, marcada, onElegir, textoOtras = 'Otras recetas', placeholder = 'Buscar receta…',
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [activo, setActivo] = useState(0);
  const [posicion, setPosicion] = useState(null);
  const boton = useRef(null);
  const panel = useRef(null);
  const actual = valor ? porId[valor] : null;

  const resultados = useMemo(
    () => (abierto ? buscarRecetas({ recetas, texto, sugeridas }) : { sugeridas: [], otras: [] }),
    [abierto, recetas, texto, sugeridas],
  );
  const todas = [...resultados.sugeridas, ...resultados.otras];
  const visibles = todas.slice(0, MAX_VISIBLES);
  const nSugeridas = Math.min(resultados.sugeridas.length, MAX_VISIBLES);

  function abrir() {
    const r = boton.current.getBoundingClientRect();
    const ancho = Math.max(r.width, 320);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
    setPosicion(window.innerHeight - r.bottom > 300
      ? { top: r.bottom + 2, left, width: ancho }
      : { bottom: window.innerHeight - r.top + 2, left, width: ancho });
    setTexto('');
    setActivo(0);
    setAbierto(true);
  }

  function elegir(id) {
    setAbierto(false);
    onElegir(id);
  }

  // Se cierra al hacer clic fuera, al cambiar el tamaño o al desplazar la página (no la lista)
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (!panel.current?.contains(e.target) && !boton.current?.contains(e.target)) setAbierto(false); };
    const desplazar = (e) => { if (!panel.current?.contains(e.target)) setAbierto(false); };
    const cerrar = () => setAbierto(false);
    document.addEventListener('mousedown', fuera);
    window.addEventListener('scroll', desplazar, true);
    window.addEventListener('resize', cerrar);
    return () => {
      document.removeEventListener('mousedown', fuera);
      window.removeEventListener('scroll', desplazar, true);
      window.removeEventListener('resize', cerrar);
    };
  }, [abierto]);

  function teclas(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((a) => Math.min(a + 1, visibles.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (visibles[activo]) elegir(visibles[activo].id); }
    else if (e.key === 'Escape') { setAbierto(false); boton.current?.focus(); }
  }

  const opcion = (r, i) => (
    <li
      key={r.id} role="option" aria-selected={i === activo} className={i === activo ? 'activa' : undefined}
      onMouseEnter={() => setActivo(i)} onClick={() => elegir(r.id)}
    >
      {conLista(r)}
    </li>
  );

  return (
    <>
      <button
        ref={boton} type="button" className={`selector${marcada ? ' marcada' : ''}${actual ? '' : ' vacio'}`}
        aria-label={etiqueta} title={actual ? conLista(actual) : undefined} onClick={() => (abierto ? setAbierto(false) : abrir())}
      >
        {actual ? conLista(actual) : '—'}
      </button>
      {/* El buscador se dibuja en <body> para quedar siempre encima (las celdas fijas de las tablas crean su propia capa) */}
      {abierto && createPortal(
        <div ref={panel} className="selector-panel" style={{ position: 'fixed', ...posicion }}>
          <input
            type="search" autoFocus placeholder={placeholder} value={texto} aria-label={`Buscar para ${etiqueta}`}
            onChange={(e) => { setTexto(e.target.value); setActivo(0); }} onKeyDown={teclas}
          />
          <ul role="listbox" aria-label={etiqueta}>
            {valor && <li className="quitar" onClick={() => elegir('')}>— Dejar vacía</li>}
            {nSugeridas > 0 && <li className="grupo">Sugeridas ({resultados.sugeridas.length})</li>}
            {visibles.slice(0, nSugeridas).map((r, i) => opcion(r, i))}
            {visibles.length > nSugeridas && <li className="grupo">{textoOtras} ({resultados.otras.length})</li>}
            {visibles.slice(nSugeridas).map((r, i) => opcion(r, nSugeridas + i))}
          </ul>
          {!todas.length && <p className="hint">Sin resultados.</p>}
          {todas.length > MAX_VISIBLES && <p className="hint">Se muestran {MAX_VISIBLES} de {todas.length}. Escribe para filtrar.</p>}
        </div>,
        document.body,
      )}
    </>
  );
}
