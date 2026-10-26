import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api/client.js';
import BarraSeleccion from '../components/BarraSeleccion.jsx';
import FormReceta from '../components/FormReceta.jsx';
import GestionListas from '../components/GestionListas.jsx';
import Modal from '../components/Modal.jsx';
import Mensaje from '../components/Mensaje.jsx';
import Paginador from '../components/Paginador.jsx';
import TablaRecetas from '../components/TablaRecetas.jsx';
import { useBusqueda } from '../hooks/useBusqueda.js';
import { useSeleccion } from '../hooks/useSeleccion.js';
import { useSondeo } from '../hooks/useSondeo.js';

const POR_PAGINA = 50;

export default function Recetas() {
  const [params, setParams] = useSearchParams();
  const listaId = params.get('lista') ?? '';
  const { texto, setTexto, q } = useBusqueda();

  const [listas, setListas] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState({ total: 0, items: [] });
  const [mensaje, setMensaje] = useState(null);
  const [formulario, setFormulario] = useState(null); // null | { receta: null (nueva) | receta completa }
  const [version, setVersion] = useState(0);          // cambia tras editar: descarta detalles abiertos
  const { seleccionados, alternar, alternarTodos, limpiar } = useSeleccion();

  const cargarListas = useCallback(() => api.listas.listar('recetas').then(setListas).catch(() => {}), []);
  const cargarRecetas = useCallback(
    () => api.recetas.listar({ lista_id: listaId, q, pagina, por_pagina: POR_PAGINA })
      .then(setDatos)
      .catch((e) => setMensaje({ error: true, texto: `No se pudieron cargar las recetas: ${e.message}` })),
    [listaId, q, pagina],
  );

  useEffect(() => { cargarListas(); }, [cargarListas]);
  // Al cambiar el filtro se vuelve a la página 1 en el mismo render (evita pedir una página que ya no existe)
  const filtro = `${listaId}|${q}`;
  const [filtroAnterior, setFiltroAnterior] = useState(filtro);
  if (filtro !== filtroAnterior) {
    setFiltroAnterior(filtro);
    setPagina(1);
  }
  useEffect(() => { cargarRecetas(); }, [cargarRecetas]);
  useEffect(() => { limpiar(); }, [listaId, q, pagina, limpiar]); // la selección es de la página visible

  // Mientras alguna lista se esté importando, todo se refresca solo
  useSondeo(async () => { await cargarListas(); await cargarRecetas(); }, 2000,
    listas.some((l) => l.importaciones_activas > 0));

  function elegirLista(id) {
    setParams(id ? { lista: id } : {});
    setMensaje(null);
  }

  async function alCambiarListas(msg) {
    setMensaje(msg);
    await cargarListas();
    await cargarRecetas();
  }

  async function recargar(msg) {
    setMensaje(msg);
    setVersion((v) => v + 1);
    await Promise.all([cargarListas(), cargarRecetas()]);
  }

  async function editar(r) {
    try {
      setFormulario({ receta: await api.recetas.obtener(r.id) });
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  async function eliminarUna(r) {
    if (!window.confirm(`¿Eliminar la receta “${r.nombre}”? También se quitará de los menús donde esté asignada.`)) return;
    try {
      await api.recetas.eliminar(r.id);
      await recargar({ texto: `Receta “${r.nombre}” eliminada.` });
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  async function eliminarSeleccionadas() {
    const ids = [...seleccionados];
    if (!window.confirm(`¿Eliminar ${ids.length} recetas? También se quitarán de los menús donde estén asignadas.`)) return;
    try {
      const r = await api.recetas.eliminarVarios(ids);
      limpiar();
      await recargar({ texto: `${r.eliminados} recetas eliminadas.` });
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  async function alGuardar(receta) {
    const nueva = !formulario.receta;
    setFormulario(null);
    await recargar({ texto: `Receta “${receta.nombre}” ${nueva ? 'creada' : 'actualizada'}.` });
  }

  const listaSel = listas.find((l) => String(l.id) === listaId);
  const vacio = q ? 'Sin resultados para esa búsqueda.' : 'Sin recetas todavía. Cárgalas desde “Cargar datos”.';

  return (
    <section>
      <h1>Recetas</h1>
      <p className="lead">
        Platos con sus productos y cantidades por persona, organizados por listas. Abre una receta para ver sus ingredientes.
      </p>
      <Mensaje mensaje={mensaje} />

      <h2>Listas de recetas <span className="count">({listas.length})</span></h2>
      <GestionListas tipo="recetas" listas={listas} seleccionada={listaId} onElegir={elegirLista} onCambio={alCambiarListas} />

      <div className="row seccion">
        <h2>
          {listaSel ? `Recetas de “${listaSel.nombre}”` : 'Todas las recetas'}{' '}
          <span className="count">({datos.total})</span>
        </h2>
        <div className="row">
          <button className="btn primary" onClick={() => setFormulario({ receta: null })}>+ Nueva receta</button>
          <input
            type="search" className="search" placeholder="Buscar por plato, código o ingrediente"
            value={texto} onChange={(e) => setTexto(e.target.value)}
          />
          <select aria-label="Lista" value={listaId} onChange={(e) => elegirLista(e.target.value)}>
            <option value="">Todas las listas</option>
            {listas.map((l) => <option key={l.id} value={l.id}>{l.nombre} ({l.total_items})</option>)}
          </select>
        </div>
      </div>
      <BarraSeleccion
        cantidad={seleccionados.size} elementos="recetas"
        onEliminar={eliminarSeleccionadas} onLimpiar={limpiar}
      />
      <TablaRecetas
        key={`${listaId}-${q}-${pagina}-${version}`}
        recetas={datos.items} mostrarLista={!listaId} vacio={vacio}
        seleccionados={seleccionados} onAlternar={alternar}
        onAlternarTodos={() => alternarTodos(datos.items.map((r) => r.id))}
        onEditar={editar} onEliminar={eliminarUna}
      />
      <Paginador total={datos.total} pagina={pagina} porPagina={POR_PAGINA} onCambiar={setPagina} />

      <Modal
        abierto={Boolean(formulario)} ancho="ancho" onCerrar={() => setFormulario(null)}
        titulo={formulario?.receta ? `Editar “${formulario.receta.nombre}”` : 'Nueva receta'}
      >
        {formulario && (
          <FormReceta
            receta={formulario.receta} listas={listas} listaPorDefecto={listaId || undefined}
            onGuardado={alGuardar} onCancelar={() => setFormulario(null)}
          />
        )}
      </Modal>
    </section>
  );
}
