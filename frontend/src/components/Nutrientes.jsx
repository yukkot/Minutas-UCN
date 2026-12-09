import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { DIAS, TIEMPOS } from '../constants.js';
import { clave, enOpcion, totalOpciones } from '../evaluacion.js';
import { formatoNumero } from '../utils.js';
import { sumar, valor } from '../nutricion.js';
import Cargando from './Cargando.jsx';
import SelectorReceta from './SelectorReceta.jsx';

const PRINCIPALES = ['energia', 'proteinas', 'hidratos_carbono', 'lipidos'];
const n2 = (v) => (v === null || v === undefined ? '—' : formatoNumero(v, 2));

/**
 * Fase 3: ficha de un día. Cada receta se abre en sus ingredientes; cada ingrediente se une a un alimento
 * de la tabla de composición y con sus gramos se calculan los nutrientes. Al final, el total por opción
 * y el % de adecuación respecto de las kcal de la minuta.
 */
export default function Nutrientes({ menu, filas, porId, semana }) {
  const [diaSemana, setDiaSemana] = useState(0);
  const [nutrientes, setNutrientes] = useState([]);
  const [alimentos, setAlimentos] = useState([]);
  const [detalle, setDetalle] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.ingredientes.nutrientes(), api.fase3.alimentos()])
      .then(([n, a]) => { setNutrientes(n); setAlimentos(a.map((x) => ({ ...x, nombre: `${x.nombre} · ${x.fuente}` }))); })
      .catch((e) => setError(e.message));
  }, []);

  const dia = semana * menu.dias + diaSemana;
  const platos = filas
    .map((f) => ({ fila: f, recetaId: menu.asignaciones[clave(dia, f.tiempo, f.componente, f.opcion)] }))
    .filter((p) => p.recetaId);
  const ids = [...new Set(platos.map((p) => p.recetaId))];
  const idsTexto = ids.join(',');

  const cargar = useCallback(() => {
    if (!idsTexto) { setDetalle({}); return Promise.resolve(); }
    return api.fase3.detalle(idsTexto.split(',')).then(setDetalle).catch((e) => setError(e.message));
  }, [idsTexto]);
  useEffect(() => { setDetalle(null); cargar(); }, [cargar]);

  const alimentosPorId = useMemo(() => Object.fromEntries(alimentos.map((a) => [a.id, a])), [alimentos]);
  const claves = nutrientes.map((n) => n.clave);

  async function unir(linea, cambios) {
    setError(null);
    try {
      await api.fase3.unir({ producto: linea.producto, ingrediente_id: linea.alimento?.id ?? null, gramos_unidad: linea.gramos_unidad, ...cambios });
      await cargar();
    } catch (e) {
      setError(e.message);
    }
  }

  const selectorDias = (
    <div className="row mb seg" role="radiogroup" aria-label="Día">
      {DIAS.slice(0, menu.dias).map((d, i) => (
        <label key={d}>
          <input type="radio" name="dia-fase3" checked={i === diaSemana} onChange={() => setDiaSemana(i)} />
          {d}
        </label>
      ))}
    </div>
  );

  if (error) return <div>{selectorDias}<p className="msg err">{error}</p></div>;
  if (!detalle || !nutrientes.length) return <div>{selectorDias}<Cargando /></div>;
  if (!platos.length) return <div>{selectorDias}<div className="empty">Este día no tiene recetas en la grilla.</div></div>;

  // Avisos de datos incompletos del día
  // Solo alimentos: los envases e insumos no se cuentan
  const comestibles = (recetaId) => (detalle[recetaId] ?? []).filter((l) => !l.no_alimento);
  const lineasDia = platos.flatMap((p) => comestibles(p.recetaId));
  const sinAlimento = new Set(lineasDia.filter((l) => !l.alimento).map((l) => l.producto)).size;
  const sinPeso = new Set(lineasDia.filter((l) => l.gramos_bruto === null).map((l) => l.producto)).size;
  const sinKcal = new Set(lineasDia.filter((l) => l.alimento && valor(l, 'energia') === null && l.gramos_neto !== null).map((l) => l.producto)).size;

  // Totales por opción: platos compartidos + el principal de esa opción, por tiempo de comida
  const nOpciones = totalOpciones(menu);
  const resumen = Array.from({ length: nOpciones }, (_, k) => {
    const delaOpcion = platos.filter((p) => enOpcion(menu, p.fila, k + 1));
    const porTiempo = menu.tiempos.map((t) => {
      const lineas = delaOpcion.filter((p) => p.fila.tiempo === t.id).flatMap((p) => comestibles(p.recetaId));
      const meta = menu.kcal && t.porcentaje !== null ? (Number(menu.kcal) * t.porcentaje) / 100 : null;
      return { tiempo: TIEMPOS.find((x) => x.id === t.id).nombre, totales: sumar(lineas, PRINCIPALES), meta };
    });
    const totales = sumar(delaOpcion.flatMap((p) => comestibles(p.recetaId)), PRINCIPALES);
    return { opcion: k + 1, porTiempo, totales };
  });
  const kcalDia = menu.kcal ? Number(menu.kcal) : null;
  const porcentajeServicio = menu.tiempos.reduce((s, t) => s + (t.porcentaje ?? 0), 0);
  const conPorcentaje = menu.tiempos.every((t) => t.porcentaje !== null);
  const metaServicio = kcalDia && conPorcentaje && porcentajeServicio > 0 ? (kcalDia * porcentajeServicio) / 100 : null;

  return (
    <div className="fase3">
      {selectorDias}

      {(sinAlimento > 0 || sinPeso > 0 || sinKcal > 0) && (
        <ul className="avisos-fase3">
          {sinAlimento > 0 && <li>{sinAlimento} productos sin alimento: elige uno en la columna "Alimento" (se guarda para todas las recetas).</li>}
          {sinPeso > 0 && <li>{sinPeso} productos en unidades sin peso: escribe los gramos de 1 unidad.</li>}
          {sinKcal > 0 && <li>{sinKcal} alimentos sin dato de kcal en la tabla de composición: se suman como 0.</li>}
        </ul>
      )}

      <div className="fase3-cuerpo">
      <div className="fase3-fichas">
      {platos.map(({ fila, recetaId }) => {
        const lineas = comestibles(recetaId);
        const insumos = (detalle[recetaId] ?? []).filter((l) => l.no_alimento);
        const total = sumar(lineas, claves);
        const gramos = lineas.reduce((s, l) => s + (l.gramos_neto ?? 0), 0);
        return (
          <section key={`${fila.tiempo}|${fila.componente}|${fila.opcion}`} className="ficha">
            <h3>{fila.etiqueta}: <span className="ficha-receta">{porId[recetaId]?.nombre}</span></h3>
            {!lineas.length ? <p className="hint">Esta receta no tiene ingredientes.</p> : (
              <div className="scroll">
                <table className="tabla-fase3">
                  <thead>
                    <tr>
                      <th className="fijo1">Producto (receta)</th>
                      <th className="fijo2">Alimento (tabla de composición)</th>
                      <th>g bruto</th>
                      <th>g al plato</th>
                      {nutrientes.map((n) => <th key={n.clave}>{n.etiqueta}{n.unidad ? ` (${n.unidad})` : ''}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {lineas.map((l) => (
                      <tr key={l.orden}>
                        <td className="fijo1" title={l.producto_nombre}>{l.producto_nombre}</td>
                        <td className="fijo2">
                          <SelectorReceta
                            valor={l.alimento?.id} recetas={alimentos} porId={alimentosPorId}
                            sugeridas={new Set(l.sugerencias.map((s) => s.id))} etiqueta={`Alimento para ${l.producto_nombre}`}
                            marcada={!l.alimento} textoOtras="Otros alimentos" placeholder="Buscar alimento…"
                            onElegir={(id) => unir(l, { ingrediente_id: id || null })}
                          />
                          {!l.alimento && (
                            <button type="button" className="enlace" onClick={() => unir(l, { no_alimento: true })}>No es alimento</button>
                          )}
                        </td>
                        <td className="num">
                          {normalizarUnidad(l.unidad) === 'UN' ? (
                            <span className="por-unidad">
                              {formatoNumero(l.cantidad, 3)} UN ×
                              <input
                                key={`${l.producto}-${l.gramos_unidad}`} type="number" min="0" step="any" className="numero"
                                aria-label={`Gramos de 1 unidad de ${l.producto_nombre}`} defaultValue={l.gramos_unidad ?? ''} placeholder="g"
                                onBlur={(e) => { const v = e.target.value; if (String(v) !== String(l.gramos_unidad ?? '')) unir(l, { gramos_unidad: v || null }); }}
                              />
                            </span>
                          ) : n2(l.gramos_bruto)}
                        </td>
                        <td className="num">{n2(l.gramos_neto)}</td>
                        {nutrientes.map((n) => <td key={n.clave} className="num">{n2(valor(l, n.clave))}</td>)}
                      </tr>
                    ))}
                    <tr className="fila-total">
                      <td className="fijo1">Total</td>
                      <td className="fijo2" />
                      <td />
                      <td className="num">{n2(gramos)}</td>
                      {nutrientes.map((n) => <td key={n.clave} className="num">{n2(total[n.clave])}</td>)}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
            {insumos.length > 0 && (
              <p className="insumos">
                Envases e insumos (no se cuentan):{' '}
                {insumos.map((l) => (
                  <button key={l.orden} type="button" className="chip" title="Clic: sí es alimento" onClick={() => unir(l, { no_alimento: false })}>
                    {l.producto_nombre}
                  </button>
                ))}
              </p>
            )}
          </section>
        );
      })}

      </div>

      {/* Panel fijo a la derecha, como "Debes cumplir" en la grilla */}
      {/* Panel fijo a la derecha, como "Debes cumplir" en la grilla */}
      <aside className="avisos fase3-total" aria-label="Total del día">
        <h2>Total del día</h2>
        {metaServicio !== null && (
          <p className="meta-explicacion">
            Requerimiento diario <b>{kcalTexto(kcalDia)}</b>.{' '}
            {menu.tiempos.length === 1 ? 'Esta minuta tiene un tiempo de comida que cubre' : 'Los tiempos de esta minuta suman'}{' '}
            {formatoNumero(porcentajeServicio, 0)} %: la meta del servicio es <b>{kcalTexto(metaServicio)}</b>.
          </p>
        )}
        {resumen.map((o) => (
          <div key={o.opcion} className="opcion-total">
            {nOpciones > 1 && <h3>Opción {o.opcion}</h3>}
            {o.porTiempo.map((t) => <Avance key={t.tiempo} titulo={t.tiempo} totales={t.totales} meta={t.meta} />)}
            <Avance titulo="Día completo" totales={o.totales} meta={metaServicio ?? kcalDia} destacado
              extra={kcalDia && metaServicio !== null && metaServicio !== kcalDia
                ? `${formatoNumero((o.totales.energia * 100) / kcalDia, 1)} % de las ${kcalTexto(kcalDia)} diarias` : null} />
          </div>
        ))}
      </aside>
      </div>
    </div>
  );
}

const normalizarUnidad = (u) => String(u ?? '').trim().toUpperCase();

const kcalTexto = (v) => `${formatoNumero(v, 0)} kcal`;

/** Tarjeta "llevo X de Y kcal" con barra de avance y macronutrientes. */
function Avance({ titulo, totales, meta, destacado = false, extra = null }) {
  const pct = meta ? (totales.energia * 100) / meta : null;
  const estado = pct === null ? '' : pct > 110 ? ' sobre' : pct < 90 ? ' bajo' : ' ok';
  return (
    <div className={`avance${destacado ? ' destacado' : ''}`}>
      <div className="avance-linea">
        <b>{titulo}</b>
        <span>
          {formatoNumero(totales.energia, 0)}{meta ? ` de ${kcalTexto(meta)}` : ' kcal'}
          {pct !== null && <b className={`avance-pct${estado}`}> · {formatoNumero(pct, 0)} %</b>}
        </span>
      </div>
      {pct !== null && (
        <div className="barra" role="progressbar" aria-label={`${titulo}: ${formatoNumero(pct, 0)} % de la meta`}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))}>
          <div className={`relleno${estado}`} style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
      )}
      <div className="avance-macros">
        P {formatoNumero(totales.proteinas, 1)} g · HC {formatoNumero(totales.hidratos_carbono, 1)} g · L {formatoNumero(totales.lipidos, 1)} g
      </div>
      {extra && <div className="avance-macros">{extra}</div>}
    </div>
  );
}
