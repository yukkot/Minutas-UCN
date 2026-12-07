import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import FormConfiguracion from '../components/FormConfiguracion.jsx';
import Mensaje from '../components/Mensaje.jsx';
import Modal from '../components/Modal.jsx';
import { DIAS, DIAS_SERVICIO, TIEMPOS } from '../constants.js';
import { fechaDelDia, kcal } from '../utils.js';

/** "Recetas Cliente" -> "RC" */
const iniciales = (nombre) => nombre.split(/\s+/).filter(Boolean).map((p) => p[0].toUpperCase()).join('');

const clave = (dia, tiempo) => `${dia}-${tiempo}`;

// items del backend [{dia, tiempo, receta_id}] <-> objeto { "0-almuerzo": 3 }
const aMapa = (items) => Object.fromEntries(items.map((i) => [clave(i.dia, i.tiempo), i.receta_id]));
// Solo guarda lo que cabe en la configuración actual (días y tiempos elegidos)
const aItems = (mapa, totalDias, tiempos) =>
  Object.entries(mapa)
    .map(([k, receta_id]) => {
      const [dia, tiempo] = k.split('-');
      return { dia: Number(dia), tiempo, receta_id };
    })
    .filter((i) => i.dia < totalDias && tiempos.includes(i.tiempo));

const totalDias = (m) => m.dias * m.semanas;
const idsTiempos = (m) => m.tiempos.map((t) => t.id);

/** Resumen de una línea: "Minera · 2500 kcal · 4 semanas · Lunes a sábado" */
function resumen(m) {
  const partes = [
    m.servicio,
    m.kcal && `${Number(m.kcal)} kcal`,
    `${m.semanas} ${m.semanas === 1 ? 'semana' : 'semanas'}`,
    DIAS_SERVICIO.find((d) => d.valor === m.dias)?.nombre,
  ];
  return partes.filter(Boolean).join(' · ');
}

export default function MenuSemanal() {
  const [recetas, setRecetas] = useState([]);
  const [menus, setMenus] = useState([]);
  const [menu, setMenu] = useState(null); // minuta abierta + asignaciones
  const [semana, setSemana] = useState(0);
  const [config, setConfig] = useState(null); // null: cerrado; { minuta } nueva (null) o existente
  const [cambios, setCambios] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [rec, lista] = await Promise.all([api.recetas.listar(), api.menus.listar()]);
        setRecetas(rec);
        setMenus(lista);
        if (lista.length) abrir(lista[0].id);
      } catch (e) {
        setMensaje({ error: true, texto: e.message });
      }
    })();
  }, []);

  const porId = useMemo(() => Object.fromEntries(recetas.map((r) => [r.id, r])), [recetas]);

  function mostrar(m) {
    setMenu({ ...m, asignaciones: aMapa(m.items) });
    setSemana(0);
    setCambios(false);
  }

  async function abrir(id) {
    mostrar(await api.menus.obtener(id));
  }

  /** Guarda la configuración: crea la minuta si es nueva o la actualiza conservando lo asignado. */
  async function guardarConfiguracion(datos) {
    if (!config.minuta) {
      const m = await api.menus.crear(datos);
      setMenus((prev) => [m, ...prev]);
      mostrar(m);
      setMensaje({ texto: `Minuta “${m.nombre}” creada.` });
    } else {
      const nuevos = { ...menu, ...datos };
      const m = await api.menus.actualizar(menu.id, {
        ...datos, items: aItems(menu.asignaciones, totalDias(nuevos), idsTiempos(nuevos)),
      });
      setMenus((prev) => prev.map((x) => (x.id === m.id ? m : x)));
      mostrar(m);
      setMensaje({ texto: 'Configuración guardada.' });
    }
    setConfig(null);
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
      await api.menus.actualizar(menu.id, { items: aItems(menu.asignaciones, totalDias(menu), idsTiempos(menu)) });
      setCambios(false);
      setMensaje({ texto: 'Minuta guardada.' });
    } catch (e) {
      setMensaje({ error: true, texto: e.message });
    }
  }

  const editar = (asignaciones) => { setMenu((m) => ({ ...m, asignaciones })); setCambios(true); setMensaje(null); };

  function asignar(dia, tiempo, valor) {
    const asignaciones = { ...menu.asignaciones };
    if (valor === '') delete asignaciones[clave(dia, tiempo)];
    else asignaciones[clave(dia, tiempo)] = Number(valor);
    editar(asignaciones);
  }

  function alAzar() {
    const asignaciones = {};
    for (let d = 0; d < totalDias(menu); d++) {
      for (const id of idsTiempos(menu)) {
        const delTiempo = recetas.filter((r) => r.tipo === id);
        const pool = delTiempo.length ? delTiempo : recetas;
        asignaciones[clave(d, id)] = pool[Math.floor(Math.random() * pool.length)].id;
      }
    }
    editar(asignaciones);
  }

  function totalDia(dia) {
    let suma = 0, asignados = 0, hayKcal = false;
    for (const id of idsTiempos(menu)) {
      const r = porId[menu.asignaciones[clave(dia, id)]];
      if (!r) continue;
      asignados++;
      const k = kcal(r);
      if (k !== null) { suma += k; hayKcal = true; }
    }
    return { suma, asignados, hayKcal };
  }

  const modal = (
    <Modal
      abierto={Boolean(config)} ancho="ancho" onCerrar={() => setConfig(null)}
      titulo={config?.minuta ? 'Configuración de la minuta' : 'Nueva minuta'}
    >
      {config && <FormConfiguracion minuta={config.minuta} onGuardar={guardarConfiguracion} onCancelar={() => setConfig(null)} />}
    </Modal>
  );

  if (!recetas.length) {
    return (
      <section>
        <h1>Planificar minuta</h1>
        <Mensaje mensaje={mensaje} />
        <div className="empty">Primero carga recetas desde “Cargar datos” para armar la minuta.</div>
      </section>
    );
  }

  // Días de la semana que se está viendo: índice global = semana × días por semana + i
  const diasSemana = menu ? DIAS.slice(0, menu.dias).map((nombre, i) => ({
    nombre, indice: semana * menu.dias + i, fecha: fechaDelDia(menu.fecha_inicio, semana, i),
  })) : [];
  const tiemposMenu = menu ? menu.tiempos.map((t) => TIEMPOS.find((x) => x.id === t.id)) : [];

  return (
    <section>
      <h1>Planificar minuta</h1>

      <div className="row mb">
        <label>
          Minuta{' '}
          <select value={menu?.id ?? ''} onChange={(e) => abrir(Number(e.target.value))} disabled={!menus.length}>
            {!menus.length && <option value="">Sin minutas</option>}
            {menus.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => setConfig({ minuta: null })}>Nueva minuta</button>
        {menu && <button className="btn" onClick={() => setConfig({ minuta: menu })}>Configuración</button>}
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
            <button className="btn" onClick={alAzar}>Rellenar al azar</button>
            <button className="btn danger" onClick={() => editar({})}>Vaciar</button>
            <button className="btn primary" onClick={guardar} disabled={!cambios}>
              {cambios ? 'Guardar minuta' : 'Guardado'}
            </button>
          </div>

          <div className="scroll">
            <div className="week" style={{ '--days': menu.dias }}>
              <div className="hd" />
              {diasSemana.map((d) => <div key={d.indice} className="hd">{d.nombre}{d.fecha && ` ${d.fecha}`}</div>)}

              {tiemposMenu.map((t) => (
                <Fila key={t.id} etiqueta={t.nombre}>
                  {diasSemana.map((d) => (
                    <div key={d.indice}>
                      <select
                        aria-label={`${t.nombre} ${d.nombre}`}
                        value={menu.asignaciones[clave(d.indice, t.id)] ?? ''}
                        onChange={(e) => asignar(d.indice, t.id, e.target.value)}
                      >
                        <option value="">—</option>
                        {recetas.map((r) => <option key={r.id} value={r.id}>{r.nombre}{r.lista_nombre ? ` [${iniciales(r.lista_nombre)}]` : ''}</option>)}
                      </select>
                    </div>
                  ))}
                </Fila>
              ))}

              <Fila etiqueta="Total">
                {diasSemana.map((d) => {
                  const { suma, asignados, hayKcal } = totalDia(d.indice);
                  return (
                    <div key={d.indice} className="tot">
                      {hayKcal && <><b>{Math.round(suma)} kcal</b><br /></>}
                      {asignados} de {tiemposMenu.length} tiempos
                    </div>
                  );
                })}
              </Fila>
            </div>
          </div>
        </>
      )}
      {modal}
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
