import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import Cargando from '../components/Cargando.jsx';
import CorregirCategorias from '../components/CorregirCategorias.jsx';
import FormConfiguracion from '../components/FormConfiguracion.jsx';
import FormReglas from '../components/FormReglas.jsx';
import Mensaje from '../components/Mensaje.jsx';
import Modal from '../components/Modal.jsx';
import Nutrientes from '../components/Nutrientes.jsx';
import SelectorReceta from '../components/SelectorReceta.jsx';
import { COMPONENTES, DIAS, DIAS_SERVICIO, TIEMPOS } from '../constants.js';
import { clave, evaluar } from '../evaluacion.js';
import { completar } from '../generador.js';
import { fechaDelDia, kcal } from '../utils.js';

// Cada casilla se guarda con la clave día | tiempo | componente | opción (ver evaluacion.js)
const aMapa = (items) => Object.fromEntries(items.map((i) => [clave(i.dia, i.tiempo, i.componente, i.opcion), i.receta_id]));
const aItems = (mapa) => Object.entries(mapa).map(([k, receta_id]) => {
  const [dia, tiempo, componente, opcion] = k.split('|');
  return { dia: Number(dia), tiempo, componente, opcion: Number(opcion), receta_id };
});

const totalDias = (m) => m.dias * m.semanas;

/** Filas de la grilla: una por componente de cada tiempo; el plato principal se repite por opción y la entrada por cantidad. */
function filasDe(m) {
  const variosTiempos = m.tiempos.length > 1;
  return m.tiempos.flatMap((t) => t.componentes.flatMap((componente) => {
    const opciones = componente === 'principal' ? (t.opciones ?? m.opciones) : componente === 'entrada' ? m.entradas : 1;
    return Array.from({ length: opciones }, (_, k) => {
      const nombre = `${COMPONENTES[componente]}${opciones > 1 ? ` ${k + 1}` : ''}`;
      const tiempo = TIEMPOS.find((x) => x.id === t.id).nombre;
      return { tiempo: t.id, componente, opcion: k + 1, etiqueta: variosTiempos ? `${tiempo} · ${nombre}` : nombre };
    });
  }));
}

/** Quita lo que ya no cabe en la configuración (días, tiempos, componentes u opciones quitados). */
function filtrar(mapa, m) {
  const validas = new Set(filasDe(m).map((f) => `${f.tiempo}|${f.componente}|${f.opcion}`));
  return Object.fromEntries(Object.entries(mapa).filter(([k]) => {
    const [dia, ...resto] = k.split('|');
    return Number(dia) < totalDias(m) && validas.has(resto.join('|'));
  }));
}

/** Resumen de una línea: "Minera · 2500 kcal · 4 semanas · Lunes a sábado" */
function resumen(m) {
  return [
    m.servicio,
    m.kcal && `${Number(m.kcal)} kcal`,
    `${m.semanas} ${m.semanas === 1 ? 'semana' : 'semanas'}`,
    DIAS_SERVICIO.find((d) => d.valor === m.dias)?.nombre,
  ].filter(Boolean).join(' · ');
}

const SIN_ASIGNACIONES = { categorias: {}, corregidas: {}, evitar: {} };

export default function MenuSemanal() {
  const [recetas, setRecetas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [asignaciones, setAsignaciones] = useState(SIN_ASIGNACIONES);
  const [menus, setMenus] = useState([]);
  const [menu, setMenu] = useState(null); // minuta abierta + asignaciones de la grilla
  const [semana, setSemana] = useState(0);
  const [modal, setModal] = useState(null); // { tipo: 'config' | 'reglas' | 'corregir', ... }
  const [cambios, setCambios] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [vista, setVista] = useState('grilla'); // 'grilla' (fase 2) o 'nutrientes' (fase 3)

  useEffect(() => {
    (async () => {
      try {
        const [rec, lista, cats] = await Promise.all([api.recetas.listar(), api.menus.listar(), api.categorias.listar()]);
        setRecetas(rec);
        setMenus(lista);
        setCategorias(cats);
        if (lista.length) await abrir(lista[0].id);
      } catch (e) {
        setMensaje({ error: true, texto: e.message });
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  // Categorías de cada receta (y alimentos a evitar de esta minuta): se recalculan si cambian las alergias
  const alergias = menu?.alergias ?? '';
  const cargarAsignaciones = useCallback(
    () => api.categorias.asignaciones(alergias).then(setAsignaciones).catch((e) => setMensaje({ error: true, texto: e.message })),
    [alergias],
  );
  useEffect(() => { if (menu) cargarAsignaciones(); }, [cargarAsignaciones, Boolean(menu)]);

  const porId = useMemo(() => Object.fromEntries(recetas.map((r) => [r.id, r])), [recetas]);
  const nombreCategoria = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c])), [categorias]);

  // Recetas sugeridas por componente: las que tienen alguna categoría de ese componente
  const sugeridas = useMemo(() => {
    const mapa = {};
    for (const [recetaId, ids] of Object.entries(asignaciones.categorias)) {
      for (const id of ids) {
        const cat = nombreCategoria[id];
        if (!cat || cat.buscar_en === 'ingredientes') continue; // aceite o sal no hacen que una receta sea "entrada"
        for (const componente of cat.componentes) (mapa[componente] ??= new Set()).add(Number(recetaId));
      }
    }
    return mapa;
  }, [asignaciones, nombreCategoria]);
  const SIN_SUGERIDAS = useMemo(() => new Set(), []);

  /** Corrección manual: actualiza la pantalla sin volver a pedir todo (salvo al volver a las palabras clave). */
  function aplicarCorreccion(recetaId, categoriaId, valor) {
    if (valor === null) return cargarAsignaciones();
    setAsignaciones((prev) => {
      const actuales = new Set(prev.categorias[recetaId] ?? []);
      if (valor) actuales.add(categoriaId); else actuales.delete(categoriaId);
      return {
        ...prev,
        categorias: { ...prev.categorias, [recetaId]: [...actuales] },
        corregidas: { ...prev.corregidas, [recetaId]: { ...(prev.corregidas[recetaId] ?? {}), [categoriaId]: valor } },
      };
    });
    return undefined;
  }

  function mostrar(m) {
    setMenu({ ...m, asignaciones: aMapa(m.items) });
    setSemana(0);
    setCambios(false);
  }

  async function abrir(id) {
    mostrar(await api.menus.obtener(id));
  }

  /** Crea la minuta si es nueva, o actualiza su configuración conservando lo asignado que todavía cabe. */
  async function guardarConfiguracion(datos) {
    if (!modal.minuta) {
      const m = await api.menus.crear(datos);
      setMenus((prev) => [m, ...prev]);
      mostrar(m);
      setMensaje({ texto: `Minuta “${m.nombre}” creada. Define sus reglas en “Reglas”.` });
    } else {
      const m = await api.menus.actualizar(menu.id, {
        ...datos, items: aItems(filtrar(menu.asignaciones, { ...menu, ...datos })),
      });
      setMenus((prev) => prev.map((x) => (x.id === m.id ? m : x)));
      mostrar(m);
      setMensaje({ texto: 'Configuración guardada.' });
    }
    setModal(null);
  }

  async function guardarReglas(reglas) {
    const m = await api.menus.guardarReglas(menu.id, reglas);
    setMenu((actual) => ({ ...actual, reglas: m.reglas }));
    setModal(null);
    setMensaje({ texto: 'Reglas guardadas.' });
  }

  async function eliminarMenu() {
    if (!window.confirm(`¿Eliminar la minuta “${menu.nombre}”? Esta acción no se puede deshacer.`)) return;
    try {
      await api.menus.eliminar(menu.id);
      const restantes = menus.filter((m) => m.id !== menu.id);
      setMenus(restantes);
      setMensaje({ texto: `Minuta “${menu.nombre}” eliminada.` });
      if (restantes.length) await abrir(restantes[0].id);
      else setMenu(null);
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  async function guardar() {
    try {
      await api.menus.actualizar(menu.id, { items: aItems(filtrar(menu.asignaciones, menu)) });
      setCambios(false);
      setMensaje({ texto: 'Minuta guardada.' });
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  // Ctrl+S (o Cmd+S) guarda la minuta en vez de guardar la página del navegador
  useEffect(() => {
    const alPresionar = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (menu && cambios) guardar();
      }
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  });

  const editar = (asignaciones_) => { setMenu((m) => ({ ...m, asignaciones: asignaciones_ })); setCambios(true); setMensaje(null); };

  function asignar(k, valor) {
    const nuevas = { ...menu.asignaciones };
    if (valor === '') delete nuevas[k];
    else nuevas[k] = Number(valor);
    editar(nuevas);
  }

  const filas = menu ? filasDe(menu) : [];

  /** Llena las casillas vacías tratando de cumplir las reglas; las ya puestas se respetan. */
  function completarAutomatico() {
    const { asignadas, vacias } = completar({
      menu, filas, asignadas: filtrar(menu.asignaciones, menu), recetas, categorias, asignaciones,
    });
    editar(asignadas);
    setMensaje(vacias
      ? { error: true, texto: `${vacias} casillas quedaron vacías: no hay recetas con categoría de ese componente que cumplan las reglas.` }
      : { texto: 'Minuta completada. Revisa los avisos y guarda.' });
  }

  function totalDia(dia) {
    let suma = 0, asignados = 0, hayKcal = false;
    for (const f of filas) {
      const r = porId[menu.asignaciones[clave(dia, f.tiempo, f.componente, f.opcion)]];
      if (!r) continue;
      asignados++;
      const k = kcal(r);
      if (k !== null) { suma += k; hayKcal = true; }
    }
    return { suma, asignados, hayKcal };
  }

  // Avisos en vivo con lo que hay en la grilla (aunque no esté guardado)
  const avisos = useMemo(() => (menu ? evaluar({
    menu, items: aItems(filtrar(menu.asignaciones, menu)), categorias, asignaciones,
    nombreReceta: (id) => porId[id]?.nombre ?? 'Receta',
  }) : null), [menu, categorias, asignaciones, porId]);

  /** Categorías reconocidas de la receta en esa casilla (solo las de su componente). */
  const etiquetas = (recetaId, componente) =>
    (asignaciones.categorias[recetaId] ?? []).map((id) => nombreCategoria[id]).filter((c) => c?.componentes.includes(componente));

  const ventana = modal && (
    <Modal
      abierto ancho="ancho" onCerrar={() => setModal(null)}
      titulo={modal.tipo === 'config' ? (modal.minuta ? 'Configuración de la minuta' : 'Nueva minuta')
        : modal.tipo === 'reglas' ? 'Reglas de frecuencia' : 'Categorías de la receta'}
    >
      {modal.tipo === 'config' && <FormConfiguracion minuta={modal.minuta} plantillas={menus.filter((m) => m.es_plantilla)} onGuardar={guardarConfiguracion} onCancelar={() => setModal(null)} />}
      {modal.tipo === 'reglas' && <FormReglas menu={menu} categorias={categorias} onGuardar={guardarReglas} onCancelar={() => setModal(null)} />}
      {modal.tipo === 'corregir' && (
        <CorregirCategorias receta={modal.receta} componente={modal.componente} categorias={categorias}
          asignaciones={asignaciones} onCambio={(categoriaId, valor) => aplicarCorreccion(modal.receta.id, categoriaId, valor)} />
      )}
    </Modal>
  );

  if (cargando) {
    return (
      <section>
        <h1>Planificar minuta</h1>
        <Cargando />
      </section>
    );
  }

  if (!recetas.length) {
    return (
      <section>
        <h1>Planificar minuta</h1>
        <Mensaje mensaje={mensaje} />
        <div className="empty">Primero carga recetas desde “Cargar datos” para armar la minuta.</div>
      </section>
    );
  }

  const diasSemana = menu ? DIAS.slice(0, menu.dias).map((nombre, i) => ({
    nombre, indice: semana * menu.dias + i, fecha: fechaDelDia(menu.fecha_inicio, semana, i),
  })) : [];
  const fallas = avisos ? avisos.reglas.filter((r) => !r.ok).length + avisos.repetidos.length + avisos.evitar.length : 0;

  return (
    <section>
      <h1>Planificar minuta</h1>

      <div className="row mb">
        <label>
          Minuta{' '}
          <select value={menu?.id ?? ''} onChange={(e) => abrir(Number(e.target.value))} disabled={!menus.length}>
            {!menus.length && <option value="">Sin minutas</option>}
            {menus.map((m) => <option key={m.id} value={m.id}>{m.nombre}{m.es_plantilla ? ' (plantilla)' : ''}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => setModal({ tipo: 'config', minuta: null })}>Nueva minuta</button>
        {menu && <button className="btn" onClick={() => setModal({ tipo: 'config', minuta: menu })}>Configuración</button>}
        {menu && <button className="btn" onClick={() => setModal({ tipo: 'reglas' })}>Reglas</button>}
        {menu && <button className="btn danger" onClick={eliminarMenu}>Eliminar minuta</button>}
        {menu && <span className="count">{resumen(menu)}</span>}
      </div>
      <Mensaje mensaje={mensaje} />

      {!menu ? (
        <div className="empty">Crea una minuta para empezar.</div>
      ) : (
        <>
          <div className="row mb">
            {menu.semanas > 1 && (
              <div className="row pager">
                <button className="btn btn-sm" disabled={semana === 0} onClick={() => setSemana(semana - 1)}>Anterior</button>
                <span>Semana {semana + 1} de {menu.semanas}</span>
                <button className="btn btn-sm" disabled={semana === menu.semanas - 1} onClick={() => setSemana(semana + 1)}>Siguiente</button>
              </div>
            )}
            <div className="seg" role="radiogroup" aria-label="Vista">
              <label><input type="radio" name="vista" checked={vista === 'grilla'} onChange={() => setVista('grilla')} />Grilla</label>
              <label><input type="radio" name="vista" checked={vista === 'nutrientes'} onChange={() => setVista('nutrientes')} />Nutrientes</label>
            </div>
            <button className="btn" onClick={completarAutomatico}>Completar automáticamente</button>
            <button className="btn danger" onClick={() => editar({})}>Vaciar</button>
            <button className="btn primary" onClick={guardar} disabled={!cambios}>
              {cambios ? 'Guardar minuta' : 'Guardado'}
            </button>
          </div>

          {vista === 'nutrientes' ? (
            <div className="minuta-fase3">
              <Nutrientes menu={menu} filas={filas} porId={porId} semana={semana} />
            </div>
          ) : (
          <div className="minuta-cuerpo">
            <div className="scroll">
              <div className="week" style={{ '--days': menu.dias }}>
                <div className="hd" />
                {diasSemana.map((d) => <div key={d.indice} className="hd">{d.nombre}{d.fecha && ` ${d.fecha}`}</div>)}

                {filas.map((f) => (
                  <Fila key={`${f.tiempo}|${f.componente}|${f.opcion}`} etiqueta={f.etiqueta}>
                    {diasSemana.map((d) => {
                      const k = clave(d.indice, f.tiempo, f.componente, f.opcion);
                      const recetaId = menu.asignaciones[k];
                      const cats = recetaId ? etiquetas(recetaId, f.componente) : [];
                      return (
                        <div key={d.indice}>
                          <SelectorReceta
                            valor={recetaId} recetas={recetas} porId={porId} etiqueta={`${f.etiqueta} ${d.nombre}`}
                            sugeridas={sugeridas[f.componente] ?? SIN_SUGERIDAS} marcada={avisos.marcadas.has(k)}
                            onElegir={(id) => asignar(k, id)}
                          />
                          {recetaId && (
                            <button
                              type="button" className={`etiquetas${cats.length ? '' : ' sin'}`} title="Corregir categorías"
                              onClick={() => setModal({ tipo: 'corregir', receta: porId[recetaId], componente: f.componente })}
                            >
                              {cats.length ? cats.map((c) => c.nombre).join(' · ') : 'sin categoría'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </Fila>
                ))}

                <Fila etiqueta="Total">
                  {diasSemana.map((d) => {
                    const { suma, asignados, hayKcal } = totalDia(d.indice);
                    return (
                      <div key={d.indice} className="tot">
                        {hayKcal && <><b>{Math.round(suma)} kcal</b><br /></>}
                        {asignados} de {filas.length}
                      </div>
                    );
                  })}
                </Fila>
              </div>
            </div>

            <aside className="avisos" aria-label="Avisos">
              <h2>Debes cumplir {fallas > 0 && <span className="count">({fallas})</span>}</h2>
              {!menu.reglas.length && <p className="hint">Sin reglas. Defínelas en “Reglas”.</p>}
              <ol>
                {avisos.reglas.map((r) => <li key={r.texto} className={r.ok ? 'ok' : 'falla'}>{r.ok ? '✓' : '✗'} {r.texto}</li>)}
              </ol>
              {avisos.repetidos.length > 0 && (
                <>
                  <h3>Platos repetidos antes de 12 días</h3>
                  <ul>{avisos.repetidos.map((t) => <li key={t} className="falla">{t}</li>)}</ul>
                </>
              )}
              {avisos.evitar.length > 0 && (
                <>
                  <h3>Alimentos a evitar</h3>
                  <ul>{avisos.evitar.map((t) => <li key={t} className="falla">{t}</li>)}</ul>
                </>
              )}
              {avisos.sinCategoria > 0 && <p className="hint">{avisos.sinCategoria} platos sin categoría: no cuentan en las reglas.</p>}
            </aside>
          </div>
          )}
        </>
      )}
      {ventana}
    </section>
  );
}

function Fila({ etiqueta, children }) {
  return (
    <>
      <div className="slot">{etiqueta}</div>
      {children}
    </>
  );
}
