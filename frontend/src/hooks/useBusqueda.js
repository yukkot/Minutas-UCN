import { useEffect, useState } from 'react';

/** Texto del buscador y valor aplicado con retardo (no consulta en cada tecla). */
export function useBusqueda(ms = 300) {
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(texto.trim()), ms);
    return () => clearTimeout(t);
  }, [texto, ms]);
  return { texto, setTexto, q };
}
