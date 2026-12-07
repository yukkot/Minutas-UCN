import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api/client.js';
import BarraSeleccion from '../components/BarraSeleccion.jsx';
import DataTable from '../components/DataTable.jsx';
import FormIngrediente from '../components/FormIngrediente.jsx';
import GestionListas from '../components/GestionListas.jsx';
import { IconoBasura, IconoLapiz } from '../components/Iconos.jsx';
import Modal from '../components/Modal.jsx';
import Mensaje from '../components/Mensaje.jsx';
import Paginador from '../components/Paginador.jsx';
import { useBusqueda } from '../hooks/useBusqueda.js';
import { useSeleccion } from '../hooks/useSeleccion.js';
import { useSondeo } from '../hooks/useSondeo.js';

const POR_PAGINA = 50;
const encabezado = (n) => (n.unidad ? `${n.etiqueta} (${n.unidad})` : n.etiqueta);

/** Fila de ingrediente para la tabla, con los nutrientes en el orden del Excel. */
const filaIngrediente = (nutrientes, mostrarLista) => (i) => ({
  ...(mostrarLista ? { Lista: i.lista_nombre } : {}),
  Código: i.codigo,
  Nombre: i.nombre,
  Fuente: i.fuente,
  'Porción (g)': Number(i.porcion_g),
  ...Object.fromEntries(nutrientes.map((n) => [encabezado(n), i.nutrientes?.[n.clave] ?? null])),
});

export default function Ingredientes() {
  const [params, setParams] = useSearchParams();
  const listaId = params.get('lista') ?? '';
  const { texto, setTexto, q } = useBusqueda();

  const [listas, setListas] = useState([]);
  const [nutrientes, setNutrientes] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState({ total: 0, items: [] });
  const [mensaje, setMensaje] = useState(null);
  const [formulario, setFormulario] = useState(null); // null | { ingrediente: null (nuevo) | objeto (editar) }
  const { seleccionados, alternar, alternarTodos, limpiar } = useSeleccion();

  const cargarListas = useCallback(() => api.listas.listar('ingredientes').then(setListas).catch(() => {}), []);
  const cargarIngredientes = useCallback(
    () => api.ingredientes.listar({ lista_id: listaId, q, pagina, por_pagina: POR_PAGINA })
      .then(setDatos)
      .catch((e) => setMensaje({ error: true, texto: `No se pudieron cargar los ingredientes: ${e.message}` })),
    [listaId, q, pagina],
  );

  useEffect(() => {
    cargarListas();
    api.ingredientes.nutrientes().then(setNutrientes).catch(() => setNutrientes([]));
  }, [cargarListas]);
  // Al cambiar el filtro se vuelve a la página 1 en el mismo render (evita pedir una página que ya no existe)
  const filtro = `${listaId}|${q}`;
  const [filtroAnterior, setFiltroAnterior] = useState(filtro);
  if (filtro !== filtroAnterior) {
    setFiltroAnterior(filtro);
    setPagina(1);
  }
  useEffect(() => { cargarIngredientes(); }, [cargarIngredientes]);
  useEffect(() => { limpiar(); }, [listaId, q, pagina, limpiar]); // la selección es de la página visible

  // Mientras alguna lista se esté importando, todo se refresca solo
  useSondeo(async () => { await cargarListas(); await cargarIngredientes(); }, 2000,
    listas.some((l) => l.importaciones_activas > 0));

  function elegirLista(id) {
    setParams(id ? { lista: id } : {});
    setMensaje(null);
  }

  async function alCambiarListas(msg) {
    setMensaje(msg);
    await cargarListas();
    await cargarIngredientes();
  }

  async function recargar(msg) {
    setMensaje(msg);
    await Promise.all([cargarListas(), cargarIngredientes()]);
  }

  async function eliminarUno(id) {
    const ing = datos.items.find((i) => i.id === id);
    if (!window.confirm(`¿Eliminar “${ing.nombre}” (código ${ing.codigo}) de la lista “${ing.lista_nombre}”?`)) return;
    try {
      await api.ingredientes.eliminar(id);
      await recargar({ texto: `“${ing.nombre}” eliminado.` });
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  async function eliminarSeleccionados() {
    const ids = [...seleccionados];
    if (!window.confirm(`¿Eliminar ${ids.length} alimentos? Esta acción no se puede deshacer.`)) return;
    try {
      const r = await api.ingredientes.eliminarVarios(ids);
      limpiar();
      await recargar({ texto: `${r.eliminados} alimentos eliminados.` });
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  async function alGuardar(ing) {
    const nuevo = !formulario.ingrediente;
    setFormulario(null);
    await recargar({ texto: `“${ing.nombre}” ${nuevo ? 'creado' : 'actualizado'} en la lista “${ing.lista_nombre}”.` });
  }

  const listaSel = listas.find((l) => String(l.id) === listaId);
  const vacio = q ? 'Sin resultados para esa búsqueda.' : 'Sin ingredientes todavía. Cárgalos desde “Cargar datos”.';

  return (
    <section>
      <h1>Ingredientes</h1>
      <p className="lead">Alimentos con su información nutricional por porción, organizados por listas.</p>
      <Mensaje mensaje={mensaje} />

      <GestionListas tipo="ingredientes" listas={listas} seleccionada={listaId} onElegir={elegirLista} onCambio={alCambiarListas} />

      <div className="row seccion">
        <h2>
          {listaSel ? `Alimentos de “${listaSel.nombre}”` : 'Todos los alimentos'}{' '}
          <span className="count">({datos.total})</span>
        </h2>
        <div className="row">
          <button
            className="btn primary" onClick={() => setFormulario({ ingrediente: null })} disabled={!listas.length}
            title={listas.length ? undefined : 'Primero crea o importa una lista de ingredientes'}
          >
            + Nuevo alimento
          </button>
          <input
            type="search" className="search" placeholder="Buscar por nombre, código o fuente"
            value={texto} onChange={(e) => setTexto(e.target.value)}
          />
          <select aria-label="Lista" value={listaId} onChange={(e) => elegirLista(e.target.value)}>
            <option value="">Todas las listas</option>
            {listas.map((l) => <option key={l.id} value={l.id}>{l.nombre} ({l.total_items})</option>)}
          </select>
        </div>
      </div>
      <BarraSeleccion
        cantidad={seleccionados.size} elementos="alimentos"
        onEliminar={eliminarSeleccionados} onLimpiar={limpiar}
      />
      <DataTable
        filas={datos.items.map(filaIngrediente(nutrientes, !listaId))}
        vacio={vacio}
        ids={datos.items.map((i) => i.id)}
        seleccionados={seleccionados}
        onAlternar={alternar}
        onAlternarTodos={() => alternarTodos(datos.items.map((i) => i.id))}
        acciones={(id) => (
          <div className="acciones">
            <button className="btn btn-sm btn-icono" title="Editar" aria-label="Editar" onClick={() => setFormulario({ ingrediente: datos.items.find((i) => i.id === id) })}><IconoLapiz /></button>
            <button className="btn btn-sm btn-icono danger" title="Eliminar" aria-label="Eliminar" onClick={() => eliminarUno(id)}><IconoBasura /></button>
          </div>
        )}
      />
      <Paginador total={datos.total} pagina={pagina} porPagina={POR_PAGINA} onCambiar={setPagina} />

      <Modal
        abierto={Boolean(formulario)} ancho="ancho" onCerrar={() => setFormulario(null)}
        titulo={formulario?.ingrediente ? `Editar “${formulario.ingrediente.nombre}”` : 'Nuevo alimento'}
      >
        {formulario && (
          <FormIngrediente
            ingrediente={formulario.ingrediente} listas={listas} nutrientes={nutrientes} listaPorDefecto={listaId || undefined}
            onGuardado={alGuardar} onCancelar={() => setFormulario(null)}
          />
        )}
      </Modal>
    </section>
  );
}
