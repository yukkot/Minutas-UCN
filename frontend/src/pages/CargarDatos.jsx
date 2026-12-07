import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, estaActiva } from '../api/client.js';
import DataTable from '../components/DataTable.jsx';
import FileDrop from '../components/FileDrop.jsx';
import Mensaje from '../components/Mensaje.jsx';
import HistorialImportaciones from '../components/HistorialImportaciones.jsx';
import { ProgresoImportacion } from '../components/EstadoImportacion.jsx';
import { useSondeo } from '../hooks/useSondeo.js';

// Qué se puede cargar. "lista" = tipo de lista de destino (null = no usa listas).
const TIPOS = [
  { id: 'ingredientes', nombre: 'Ingredientes (Excel)', lista: 'ingredientes', accept: '.xlsx,.xls,.csv', elemento: 'alimentos' },
  { id: 'recetas_pdf', nombre: 'Recetas (PDF)', lista: 'recetas', accept: '.pdf', elemento: 'recetas' },
  { id: 'recetas', nombre: 'Recetas (Excel)', lista: null, accept: '.xlsx,.xls,.csv', elemento: 'recetas' },
];

const modos = (elemento) => [
  { id: 'reemplazar', nombre: 'Reemplazar contenido', ayuda: `La lista queda igual al archivo: se eliminan los ${elemento} que no vengan en él.` },
  { id: 'agregar', nombre: 'Agregar y actualizar', ayuda: `Agrega los ${elemento} nuevos y actualiza los existentes (por código). No elimina nada.` },
];

const AYUDAS = {
  recetas_pdf: 'Reporte "Receta" del sistema de producción: una receta por página con su tabla de productos. '
    + 'Archivos de miles de páginas tardan algunos minutos; se procesan en segundo plano y puedes cancelarlos.',
  recetas: 'Primera hoja, fila 1 como encabezados y una columna "nombre" o "receta".',
};

/** Texto de ayuda armado desde la definición del formato que entrega el backend. */
function ayuda(tipo, formatos) {
  const formato = formatos[tipo];
  if (!formato) return AYUDAS[tipo] ?? '';
  const { filas, columnas } = formato;
  const obligatorios = columnas.filter((c) => c.obligatorio).map((c) => `${c.etiqueta} (${c.columna})`);
  return `${formato.descripcion} v${formato.version}: fila ${filas.numeracion} numerada del 1 al ${columnas.length}, `
    + `datos desde la fila ${filas.datos}. Obligatorios: ${obligatorios.join(', ')}.`;
}

const tablaAvisos = (avisos, tipo) =>
  avisos.map((a) => ({ [tipo === 'recetas_pdf' ? 'Página' : 'Fila']: a.fila, Columna: a.columna ?? '', Detalle: a.mensaje }));

function Segmentado({ nombre, opciones, valor, onChange, deshabilitadas = [] }) {
  return (
    <div className="seg" role="radiogroup">
      {opciones.map((o) => (
        <label key={o.id} className={deshabilitadas.includes(o.id) ? 'disabled' : undefined}>
          <input
            type="radio" name={nombre} value={o.id} checked={valor === o.id}
            disabled={deshabilitadas.includes(o.id)} onChange={() => onChange(o.id)}
          />
          <span>{o.nombre}</span>
        </label>
      ))}
    </div>
  );
}

export default function CargarDatos() {
  const [params] = useSearchParams();
  const tipoDeUrl = TIPOS.some((t) => t.id === params.get('tipo')) ? params.get('tipo') : 'ingredientes';
  const listaDeUrl = params.get('lista') ?? '';

  const [tipo, setTipo] = useState(tipoDeUrl);
  const [archivo, setArchivo] = useState(null);
  const [preview, setPreview] = useState(null);
  const [leyendo, setLeyendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [formatos, setFormatos] = useState({});

  // Destino (tipos que usan listas)
  const [listas, setListas] = useState([]);
  const [destino, setDestino] = useState(listaDeUrl ? 'existente' : 'nueva');
  const [listaId, setListaId] = useState(listaDeUrl);
  const [listaNombre, setListaNombre] = useState('');
  const [modo, setModo] = useState('reemplazar');

  const [historial, setHistorial] = useState([]);
  const [seguimiento, setSeguimiento] = useState(null); // importación recién encolada

  const config = TIPOS.find((t) => t.id === tipo);
  const listasDelTipo = listas.filter((l) => l.tipo === config.lista);

  const cargarHistorial = useCallback(() => api.importaciones.listar({ limite: 20 }).then(setHistorial).catch(() => {}), []);
  const cargarListas = useCallback(() => api.listas.listar('').then(setListas).catch(() => {}), []);

  useEffect(() => {
    cargarHistorial();
    cargarListas();
    api.importaciones.formatos().then(setFormatos).catch(() => setFormatos({}));
  }, [cargarHistorial, cargarListas]);

  function cambiarTipo(nuevo) {
    setTipo(nuevo);
    setArchivo(null); // el archivo de un tipo no sirve para otro
    setPreview(null);
    setMensaje(null);
    setListaId('');
    setDestino('nueva');
  }

  // Si se elige "lista existente" sin lista seleccionada (o de otro tipo), se toma la primera del tipo
  useEffect(() => {
    if (destino !== 'existente') return;
    if (!listasDelTipo.length) { if (listas.length) setDestino('nueva'); return; }
    if (!listasDelTipo.some((l) => String(l.id) === String(listaId))) setListaId(String(listasDelTipo[0].id));
  }, [destino, listaId, listas, listasDelTipo]);

  // Vista previa (síncrona, no guarda; en PDF solo las primeras páginas)
  useEffect(() => {
    if (!archivo) return undefined;
    let vigente = true;
    setPreview(null);
    setMensaje(null);
    setLeyendo(true);
    api.importaciones.previsualizar(archivo, tipo)
      .then((p) => vigente && setPreview(p))
      .catch((e) => vigente && setMensaje({ error: true, texto: e.message }))
      .finally(() => vigente && setLeyendo(false));
    return () => { vigente = false; };
  }, [archivo, tipo]);

  // Sondeo del trabajo en curso y del historial mientras haya importaciones activas
  useSondeo(async () => {
    const t = await api.importaciones.obtener(seguimiento.id);
    setSeguimiento(t);
    if (!estaActiva(t)) { cargarHistorial(); cargarListas(); }
  }, 1000, estaActiva(seguimiento));
  useSondeo(cargarHistorial, 2000, historial.some(estaActiva));

  const listaSeleccionada = listasDelTipo.find((l) => String(l.id) === String(listaId));
  const destinoValido = !config.lista
    || (destino === 'nueva' ? listaNombre.trim().length > 0 : Boolean(listaSeleccionada));

  async function importar() {
    setEnviando(true);
    setMensaje(null);
    try {
      const datosDestino = !config.lista ? {}
        : destino === 'nueva' ? { lista_nombre: listaNombre.trim() } : { lista_id: listaId, modo };
      const trabajo = await api.importaciones.importar(archivo, tipo, datosDestino);
      setSeguimiento(trabajo);
      setArchivo(null);
      setPreview(null);
      if (destino === 'nueva' && trabajo.lista_id) {
        // La lista recién creada queda seleccionada para la próxima carga
        setDestino('existente');
        setListaId(String(trabajo.lista_id));
        setListaNombre('');
      }
      cargarHistorial();
      cargarListas();
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    } finally {
      setEnviando(false);
    }
  }

  async function accion(fn, id) {
    try {
      const t = await fn(id);
      if (!seguimiento || seguimiento.id === id || fn === api.importaciones.reintentar) setSeguimiento(t);
      cargarHistorial();
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }
  const reintentar = (id) => accion(api.importaciones.reintentar, id);

  async function quitarDelHistorial(id) {
    try {
      await api.importaciones.eliminar(id);
      if (seguimiento?.id === id) setSeguimiento(null);
      cargarHistorial();
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  async function limpiarHistorial() {
    if (!window.confirm('¿Quitar del historial todas las importaciones terminadas? Los datos importados se conservan.')) return;
    try {
      const r = await api.importaciones.limpiarHistorial();
      if (seguimiento && !estaActiva(seguimiento)) setSeguimiento(null);
      setMensaje({ texto: `${r.eliminadas} importaciones quitadas del historial.` });
      cargarHistorial();
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }
  const cancelar = (id) => {
    if (window.confirm('¿Cancelar esta importación? Lo que se haya procesado se deshace y la lista queda como estaba.')) {
      accion(api.importaciones.cancelar, id);
    }
  };

  return (
    <section>
      <h1>Cargar datos</h1>
      <p className="lead">
        El archivo se revisa al instante y se procesa en segundo plano: puedes seguir usando la aplicación mientras tanto.
      </p>

      <div className="panel">
        <div className="row mb">
          <span>Tipo de datos:</span>
          <Segmentado nombre="tipo" opciones={TIPOS} valor={tipo} onChange={cambiarTipo} />
        </div>
        <p className="hint">{ayuda(tipo, formatos)}</p>

        {config.lista && (
          <fieldset className="destino">
            <legend>Lista de {config.lista} de destino</legend>
            {/* Nueva/existente y el nombre o la lista, en una sola línea */}
            <div className="row">
              <Segmentado
                nombre="destino"
                opciones={[{ id: 'nueva', nombre: 'Nueva lista' }, { id: 'existente', nombre: 'Lista existente' }]}
                valor={destino}
                onChange={setDestino}
                deshabilitadas={listasDelTipo.length ? [] : ['existente']}
              />
              {destino === 'nueva' ? (
                <label className="campo-linea">
                  Nombre de la lista
                  <input
                    type="text" maxLength={120} value={listaNombre}
                    placeholder={config.lista === 'recetas' ? 'Ej: Recetas noviembre 2025' : 'Ej: Tabla TCA 2018'}
                    onChange={(e) => setListaNombre(e.target.value)}
                  />
                </label>
              ) : (
                <label className="campo-linea">
                  Lista
                  <select value={listaId} onChange={(e) => setListaId(e.target.value)}>
                    {listasDelTipo.map((l) => (
                      <option key={l.id} value={l.id}>{l.nombre} · {l.total_items} {config.elemento}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {destino === 'existente' && (
              <>
                <div className="modos">
                  {modos(config.elemento).map((m) => (
                    <label key={m.id} className="modo">
                      <input type="radio" name="modo" value={m.id} checked={modo === m.id} onChange={() => setModo(m.id)} />
                      <span><strong>{m.nombre}</strong><br /><span className="hint">{m.ayuda}</span></span>
                    </label>
                  ))}
                </div>
                {tipo === 'recetas_pdf' && modo === 'reemplazar' && (
                  <p className="hint">Las recetas que se eliminen también se quitan de los menús donde estaban asignadas.</p>
                )}
                {listaSeleccionada?.importaciones_activas > 0 && (
                  <p className="hint">
                    Esta lista tiene {listaSeleccionada.importaciones_activas} importación(es) en curso;
                    la nueva se procesará cuando terminen.
                  </p>
                )}
              </>
            )}
          </fieldset>
        )}

        <FileDrop key={tipo} onFile={setArchivo} archivo={archivo} accept={config.accept} />
        <Mensaje mensaje={mensaje} />

        {leyendo && <p className="hint mt">Revisando el archivo…</p>}
        {preview && (
          <>
            <h2>
              Vista previa{' '}
              <span className="count">
                {preview.parcial
                  ? `primeras ${preview.paginas_leidas} de ${preview.paginas_total} páginas: ${preview.total_filas} recetas (se muestran 10)`
                  : `${preview.hoja ? `hoja “${preview.hoja}”: ` : ''}${preview.total_filas} filas válidas`
                    + `${preview.omitidas ? `, ${preview.omitidas} omitidas` : ''} (se muestran 10)`}
              </span>
            </h2>
            {preview.parcial && (
              <p className="hint">
                El resto del PDF se lee al importar. Con este tamaño puede tardar
                {preview.paginas_total > 500 ? ' algunos minutos' : ' unos segundos'}.
              </p>
            )}
            <DataTable filas={preview.filas} />

            {preview.total_avisos > 0 && (
              <>
                <h2>
                  Avisos <span className="count">({preview.total_avisos}
                  {preview.total_avisos > preview.avisos.length ? `, se muestran ${preview.avisos.length}` : ''})</span>
                </h2>
                <DataTable filas={tablaAvisos(preview.avisos, tipo)} />
              </>
            )}
          </>
        )}

        <div className="row mt">
          <button className="btn primary" disabled={!preview || leyendo || enviando || !destinoValido} onClick={importar}>
            {enviando ? 'Enviando…' : 'Importar'}
          </button>
          {preview && !destinoValido && <span className="hint">Indica el nombre de la lista o elige una existente.</span>}
        </div>

        {seguimiento && (
          <ProgresoImportacion importacion={seguimiento} onReintentar={reintentar} onCancelar={cancelar} />
        )}
      </div>

      <div className="row seccion">
        <h2>Últimas importaciones</h2>
        {historial.some((h) => !estaActiva(h)) && (
          <button className="btn btn-sm" onClick={limpiarHistorial}>Limpiar historial</button>
        )}
      </div>
      <HistorialImportaciones
        importaciones={historial} onReintentar={reintentar} onCancelar={cancelar} onEliminar={quitarDelHistorial}
      />
    </section>
  );
}
