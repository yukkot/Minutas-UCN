# Formato del PDF de recetas

Lo lee `backend/src/formatos/recetas-pdf.js` (tipo de importación `recetas_pdf`, formato `recetas-pdf@1`).
Corresponde al reporte **"Receta"** del sistema de producción.

## Estructura esperada

Una receta por página (si una receta no cabe, puede seguir en la página siguiente sin repetir el encabezado):

```
Plato:  01.01.01.0000VACUNO GANSO ASADO      Cant. por persona 0,15000 KG      Medida Casera
Producto                          Cantidad UN  Ganancia  Aprob.   Pérdida de  Aprob.    Pérdida por  Tiempo  Cantidad req.
                                               Cocción   Cocción  Limpieza    Limpieza  descongel.
1.01.01.015.00 Vacuno Ganso (V) KG  0,18000 KG    0,00    100,00      0,00     100,00        0,00  00:00    0,18000 KG
1.05.01.020.00 Aceite Vegetal L     0,00500 L     0,00    100,00      0,00     100,00        0,00            0,00500 L
```

| Dato del PDF | Campo | Notas |
|---|---|---|
| Código del plato (`01.01.01.0000`) | `recetas.codigo` | Único dentro de la lista |
| Nombre del plato | `recetas.nombre` | Obligatorio |
| Cant. por persona | `porcion_cantidad`, `porcion_unidad` | Puede venir vacío |
| Medida Casera | `medida_casera` | Puede venir vacío |
| Página | `pagina` | Para ubicar la receta en el PDF |
| "El plato no tiene receta registrada" | `sin_receta = true` | Se guarda sin ingredientes y con aviso |
| Código del producto (`1.01.01.015.00`) | `receta_ingredientes.producto_codigo` | |
| Nombre del producto | `producto_nombre` | Tal cual el PDF (incluye su unidad, ej. "Sal Fina KG") |
| Cantidad + UN | `cantidad`, `unidad` | Por persona |
| Ganancia / Aprob. cocción (%) | `ganancia_coccion_pct`, `aprovechamiento_coccion_pct` | |
| Pérdida / Aprob. limpieza (%) | `perdida_limpieza_pct`, `aprovechamiento_limpieza_pct` | |
| Pérdida por descongelación (%) + Tiempo | `perdida_descongelacion_pct`, `tiempo_descongelacion` | El tiempo es opcional |
| Cantidad req. + UN | `cantidad_requerida`, `unidad_requerida` | |

Números con coma decimal (`0,18000`) y separador de miles (`1.234,5`). La unidad `LT` se guarda como `L`.

## Reglas

| Caso | Resultado |
|---|---|
| Plato sin nombre | Se omite con aviso |
| Código de plato repetido en el mismo PDF | Se conserva el primero; los demás se omiten con aviso |
| Plato sin receta registrada o sin ingredientes reconocibles | Se guarda sin ingredientes, con aviso |
| Línea que parece producto pero no calza con las columnas | Se omite esa línea, con aviso (página y texto) |
| Ninguna receta en todo el archivo | La importación falla con un mensaje claro |

Los avisos indican la **página** del PDF.

## Cómo se procesa

1. **Vista previa** (inmediata): lee solo las primeras 20 páginas.
2. **Importar**: el PDF queda en la cola y el worker lo procesa en dos fases:
   - `leyendo`: extrae el texto página por página con pdfjs e informa el avance;
   - `guardando`: guarda las recetas por lotes, con sus ingredientes, en una sola transacción.
3. Se puede **cancelar** en cualquier momento: el worker se detiene y deshace lo que llevaba.

Referencia: el PDF de 2.180 páginas (2.180 recetas, 12.901 ingredientes) se procesó en unos 7 segundos en el
entorno de pruebas. En un PC más lento o con varias importaciones a la vez puede tardar varios minutos; por eso
todo el proceso es asíncrono, informa el avance y es cancelable.

## Si cambia el formato del reporte

Los patrones están al inicio de `recetas-pdf.js` (`RE_PLATO`, `RE_INGREDIENTE`). La interpretación de líneas
(`parsearPaginas`) no depende del PDF, así que se puede probar con líneas de texto: ver
`backend/test/recetas-pdf.test.js`. Después de cualquier cambio, ejecutar `npm test` en `backend/`.

## Ejemplo

`docs/ejemplos/recetas.pdf`: 11 páginas del reporte real (incluye 2 platos sin receta y uno con unidad `%`).
Lo usan las pruebas automáticas.
