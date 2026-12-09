import { useState } from 'react';
import { COMPONENTES, DIAS_SERVICIO, SERVICIOS, TIEMPOS, TIPOS_MINUTA, ZONAS } from '../constants.js';
import { estacion } from '../utils.js';
import ErroresFormulario from './ErroresFormulario.jsx';

const aTexto = (v) => (v === null || v === undefined ? '' : String(v));
const OTRO = 'otro';

/** Estado inicial del formulario a partir de una minuta guardada (o valores por defecto si es nueva). */
function inicial(minuta, plantillas) {
  const servicio = minuta?.servicio ?? '';
  const conocido = !servicio || SERVICIOS.includes(servicio);
  const guardados = Object.fromEntries((minuta?.tiempos ?? []).map((t) => [t.id, t]));
  return {
    nombre: minuta?.nombre ?? `Minuta ${new Date().toLocaleDateString('es-CL')}`,
    servicio: conocido ? servicio : OTRO,
    servicioOtro: conocido ? '' : servicio,
    kcal: aTexto(minuta ? minuta.kcal : 2000),
    // Un registro por tiempo de comida: marcado o no, con su % y componentes
    tiempos: Object.fromEntries(TIEMPOS.map((t) => {
      const g = guardados[t.id];
      const marcado = minuta ? Boolean(g) : t.id === 'almuerzo';
      return [t.id, {
        marcado,
        porcentaje: aTexto(g ? g.porcentaje : t.porcentaje),
        componentes: g ? g.componentes : t.porDefecto,
      }];
    })),
    opciones: aTexto(Math.min(minuta?.opciones ?? 1, 3)),
    entradas: aTexto(minuta?.entradas ?? 1),
    dias_sin_repetir: aTexto(minuta?.dias_sin_repetir ?? 5),
    fecha_inicio: minuta?.fecha_inicio ?? '',
    semanas: aTexto(minuta?.semanas ?? 1),
    dias: aTexto(minuta?.dias ?? 5),
    tipo_minuta: minuta?.tipo_minuta ?? '',
    ciclo_dias: aTexto(minuta?.ciclo_dias),
    zona: minuta?.zona ?? '',
    alergias: minuta?.alergias ?? '',
    es_plantilla: minuta?.es_plantilla ?? false,
    plantilla_id: minuta ? '' : String(plantillas[0]?.id ?? ''),
  };
}

/** Configuración de la minuta antes de planificar (pasos 1 a 5 del manual). Solo nombre y días son obligatorios. */
export default function FormConfiguracion({ minuta, plantillas = [], onGuardar, onCancelar }) {
  const [datos, setDatos] = useState(() => inicial(minuta, plantillas));
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }));
  const cambiarTiempo = (id, parcial) =>
    setDatos((d) => ({ ...d, tiempos: { ...d.tiempos, [id]: { ...d.tiempos[id], ...parcial } } }));
  function alternarComponente(id, componente) {
    const actuales = datos.tiempos[id].componentes;
    cambiarTiempo(id, {
      componentes: actuales.includes(componente) ? actuales.filter((c) => c !== componente) : [...actuales, componente],
    });
  }

  const elegidos = TIEMPOS.filter((t) => datos.tiempos[t.id].marcado);
  const sumaPorcentajes = elegidos.reduce((s, t) => s + (Number(datos.tiempos[t.id].porcentaje) || 0), 0);
  const totalDias = (Number(datos.semanas) || 0) * Number(datos.dias);
  const cicloMultiplo = datos.tipo_minuta === 'ciclica' && Number(datos.ciclo_dias) > 0
    && Number(datos.ciclo_dias) % Number(datos.dias) === 0;

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await onGuardar({
        nombre: datos.nombre,
        servicio: datos.servicio === OTRO ? datos.servicioOtro : datos.servicio,
        kcal: datos.kcal,
        tiempos: elegidos.map((t) => ({
          id: t.id, porcentaje: datos.tiempos[t.id].porcentaje, componentes: datos.tiempos[t.id].componentes,
          opciones: Number(datos.opciones),
        })),
        entradas: Number(datos.entradas),
        dias_sin_repetir: Number(datos.dias_sin_repetir),
        fecha_inicio: datos.fecha_inicio,
        semanas: Number(datos.semanas),
        dias: Number(datos.dias),
        tipo_minuta: datos.tipo_minuta,
        ciclo_dias: datos.tipo_minuta === 'ciclica' ? datos.ciclo_dias : '',
        zona: datos.zona,
        alergias: datos.alergias,
        es_plantilla: datos.es_plantilla,
        ...(minuta ? {} : { plantilla_id: datos.plantilla_id }),
      });
    } catch (err) {
      setError(err);
      setGuardando(false);
    }
  }

  const obligatorio = <span className="obligatorio" aria-hidden="true">*</span>;

  return (
    <form onSubmit={guardar} className="formulario">
      <div className="grid-campos">
        <label className="campo campo-ancho"><span>Nombre {obligatorio}</span>
          <input type="text" value={datos.nombre} onChange={cambiar('nombre')} required maxLength={120} />
        </label>
        {!minuta && (
          <label className="campo"><span>Partir de plantilla</span>
            <select value={datos.plantilla_id} onChange={cambiar('plantilla_id')}>
              <option value="">Minuta vacía</option>
              {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
        )}
        <label className="campo"><span>Es plantilla</span>
          <input type="checkbox" checked={datos.es_plantilla}
            onChange={(e) => setDatos((d) => ({ ...d, es_plantilla: e.target.checked }))} />
        </label>
        <label className="campo"><span>Servicio</span>
          <select value={datos.servicio} onChange={cambiar('servicio')}>
            <option value="">—</option>
            {SERVICIOS.map((s) => <option key={s} value={s}>{s}</option>)}
            <option value={OTRO}>Otro</option>
          </select>
        </label>
        {datos.servicio === OTRO && (
          <label className="campo"><span>¿Cuál?</span>
            <input type="text" value={datos.servicioOtro} onChange={cambiar('servicioOtro')} maxLength={80} />
          </label>
        )}
        <label className="campo"><span>Kcal diarias</span>
          <input type="number" min="1" step="any" value={datos.kcal} onChange={cambiar('kcal')} />
        </label>
      </div>

      <h3>Tiempos de comida</h3>
      <table className="tabla-edicion">
        <thead>
          <tr><th /><th>% de las kcal</th><th>Componentes</th></tr>
        </thead>
        <tbody>
          {TIEMPOS.map((t) => {
            const valor = datos.tiempos[t.id];
            return (
              <tr key={t.id}>
                <td>
                  <label className="opcion">
                    <input type="checkbox" checked={valor.marcado} onChange={(e) => cambiarTiempo(t.id, { marcado: e.target.checked })} />
                    {t.nombre}
                  </label>
                </td>
                <td>
                  <input
                    type="number" min="0" max="100" step="any" className="numero" aria-label={`% de ${t.nombre}`}
                    value={valor.porcentaje} disabled={!valor.marcado} onChange={(e) => cambiarTiempo(t.id, { porcentaje: e.target.value })}
                  />
                </td>
                <td>
                  <div className="row">
                    {t.componentes.map((c) => (
                      <label key={c} className="opcion">
                        <input type="checkbox" disabled={!valor.marcado} checked={valor.componentes.includes(c)} onChange={() => alternarComponente(t.id, c)} />
                        {COMPONENTES[c]}
                      </label>
                    ))}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {sumaPorcentajes > 0 && sumaPorcentajes !== 100 && (
        <p className="hint mt">Los % suman {sumaPorcentajes}%.</p>
      )}

      <h3>
        Días{' '}
        <span className="count">· {totalDias} días de servicio{datos.fecha_inicio && ` · ${estacion(datos.fecha_inicio)}`}</span>
      </h3>
      <div className="grid-campos">
        <label className="campo"><span>Fecha de inicio</span>
          <input type="date" value={datos.fecha_inicio} onChange={cambiar('fecha_inicio')} />
        </label>
        <label className="campo"><span>Semanas {obligatorio}</span>
          <input type="number" min="1" max="12" step="1" value={datos.semanas} onChange={cambiar('semanas')} required />
        </label>
        <label className="campo"><span>Días de servicio {obligatorio}</span>
          <select value={datos.dias} onChange={cambiar('dias')}>
            {DIAS_SERVICIO.map((d) => <option key={d.valor} value={d.valor}>{d.nombre}</option>)}
          </select>
        </label>
        <label className="campo"><span>Opciones de plato principal</span>
          <select value={datos.opciones} onChange={cambiar('opciones')}>
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="campo"><span>Entradas por día</span>
          <select value={datos.entradas} onChange={cambiar('entradas')}>
            {[1, 2].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="campo"><span>Días sin repetir plato (0 = no revisar)</span>
          <input type="number" min="0" max="84" step="1" value={datos.dias_sin_repetir} onChange={cambiar('dias_sin_repetir')} required />
        </label>
      </div>

      <h3>Tipo de minuta</h3>
      <div className="grid-campos">
        <label className="campo"><span>Tipo</span>
          <select value={datos.tipo_minuta} onChange={cambiar('tipo_minuta')}>
            <option value="">—</option>
            {TIPOS_MINUTA.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        </label>
        {datos.tipo_minuta === 'ciclica' && (
          <label className="campo"><span>Días del ciclo</span>
            <input type="number" min="1" max="84" step="1" value={datos.ciclo_dias} onChange={cambiar('ciclo_dias')} />
          </label>
        )}
      </div>
      {cicloMultiplo && (
        <p className="msg err">El ciclo es múltiplo de los días de servicio: los platos caerán siempre el mismo día de la semana.</p>
      )}

      <h3>Factores</h3>
      <div className="grid-campos">
        <label className="campo"><span>Zona</span>
          <select value={datos.zona} onChange={cambiar('zona')}>
            <option value="">—</option>
            {ZONAS.map((z) => <option key={z.id} value={z.id}>{z.nombre}</option>)}
          </select>
        </label>
        <label className="campo campo-ancho"><span>Alergias o alimentos a evitar</span>
          <input type="text" value={datos.alergias} onChange={cambiar('alergias')} placeholder="Ej: mariscos, maní" />
        </label>
      </div>

      <ErroresFormulario error={error} />
      <div className="row mt acciones-form">
        <button type="submit" className="btn primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
