import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import DataTable from '../components/DataTable.jsx';
import FormCategoria from '../components/FormCategoria.jsx';
import { IconoBasura, IconoLapiz } from '../components/Iconos.jsx';
import Mensaje from '../components/Mensaje.jsx';
import Modal from '../components/Modal.jsx';
import { COMPONENTES } from '../constants.js';

const BUSCAR_EN = { nombre: 'Nombre', ingredientes: 'Ingredientes', ambos: 'Ambos' };

const filaCategoria = (c) => ({
  Componentes: c.componentes.map((x) => COMPONENTES[x]).join(', '),
  Categoría: c.nombre,
  'Palabras clave': c.palabras.join(', '),
  Excluir: c.excluir.join(', '),
  'Buscar en': BUSCAR_EN[c.buscar_en],
  Sugerido: c.veces !== null && c.limite ? `${c.limite === 'min' ? 'mín.' : 'máx.'} ${c.veces} por ${c.periodo}` : '',
});

/** Categorías con sus palabras clave: con ellas se reconoce sola la categoría de cada receta. */
export default function Categorias() {
  const [categorias, setCategorias] = useState([]);
  const [formulario, setFormulario] = useState(null); // null: cerrado; { categoria } nueva (null) o existente
  const [mensaje, setMensaje] = useState(null);

  const cargar = () => api.categorias.listar().then(setCategorias).catch((e) => setMensaje({ error: true, texto: e.message }));
  useEffect(() => { cargar(); }, []);

  async function guardar(datos) {
    if (formulario.categoria) await api.categorias.actualizar(formulario.categoria.id, datos);
    else await api.categorias.crear(datos);
    setFormulario(null);
    setMensaje({ texto: 'Categoría guardada.' });
    await cargar();
  }

  async function eliminar(c) {
    if (!window.confirm(`¿Eliminar la categoría “${c.nombre}”? También se quita de las reglas de las minutas.`)) return;
    try {
      await api.categorias.eliminar(c.id);
      setMensaje({ texto: `Categoría “${c.nombre}” eliminada.` });
      await cargar();
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  return (
    <section>
      <h1>Categorías</h1>
      <p className="lead">Una receta entra en la categoría si su nombre o sus ingredientes contienen una de las palabras clave.</p>
      <Mensaje mensaje={mensaje} />
      <div className="row seccion">
        <h2>Todas las categorías <span className="count">({categorias.length})</span></h2>
        <button className="btn primary" onClick={() => setFormulario({ categoria: null })}>+ Nueva categoría</button>
      </div>
      <DataTable
        filas={categorias.map(filaCategoria)}
        ids={categorias.map((c) => c.id)}
        vacio="Sin categorías todavía."
        acciones={(id) => {
          const c = categorias.find((x) => x.id === id);
          return (
            <div className="acciones">
              <button className="btn btn-sm btn-icono" title="Editar" aria-label="Editar" onClick={() => setFormulario({ categoria: c })}><IconoLapiz /></button>
              <button className="btn btn-sm btn-icono danger" title="Eliminar" aria-label="Eliminar" onClick={() => eliminar(c)}><IconoBasura /></button>
            </div>
          );
        }}
      />
      <Modal
        abierto={Boolean(formulario)} ancho="ancho" onCerrar={() => setFormulario(null)}
        titulo={formulario?.categoria ? `Editar “${formulario.categoria.nombre}”` : 'Nueva categoría'}
      >
        {formulario && <FormCategoria categoria={formulario.categoria} onGuardar={guardar} onCancelar={() => setFormulario(null)} />}
      </Modal>
    </section>
  );
}
