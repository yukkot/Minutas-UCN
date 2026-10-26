-- =============================================================================
-- Recetas desde PDF: listas de recetas, ingredientes de cada receta y mejoras de la cola
-- =============================================================================

-- 1) Las listas ahora también agrupan recetas
ALTER TABLE listas DROP CONSTRAINT listas_tipo_check;
ALTER TABLE listas ADD CONSTRAINT listas_tipo_check CHECK (tipo IN ('ingredientes', 'recetas'));

-- 2) Recetas: datos del PDF y pertenencia a una lista
--    Las recetas cargadas desde Excel (antiguas) quedan sin lista y siguen funcionando igual.
ALTER TABLE recetas
  ADD COLUMN lista_id          INTEGER REFERENCES listas(id) ON DELETE CASCADE,
  ADD COLUMN codigo            TEXT,            -- código del plato, ej. 01.01.01.0000
  ADD COLUMN porcion_cantidad  NUMERIC,         -- "Cant. por persona"
  ADD COLUMN porcion_unidad    TEXT,
  ADD COLUMN medida_casera     TEXT,
  ADD COLUMN sin_receta        BOOLEAN NOT NULL DEFAULT false,  -- "El plato no tiene receta registrada"
  ADD COLUMN pagina            INTEGER;         -- página del PDF de donde salió

-- El nombre ya no es único en general (dos listas pueden tener el mismo plato):
--   * recetas sin lista (Excel antiguo): nombre único entre ellas
--   * recetas con lista (PDF): código único dentro de la lista
ALTER TABLE recetas DROP CONSTRAINT recetas_nombre_key;
CREATE UNIQUE INDEX recetas_nombre_sin_lista ON recetas (nombre) WHERE lista_id IS NULL;
ALTER TABLE recetas ADD CONSTRAINT recetas_lista_codigo_key UNIQUE (lista_id, codigo);
ALTER TABLE recetas ADD CONSTRAINT recetas_lista_requiere_codigo CHECK (lista_id IS NULL OR codigo IS NOT NULL);
CREATE INDEX idx_recetas_lista_nombre ON recetas (lista_id, nombre);

-- 3) Ingredientes de cada receta (una fila por línea del PDF)
CREATE TABLE receta_ingredientes (
  id                            BIGSERIAL PRIMARY KEY,
  receta_id                     INTEGER  NOT NULL REFERENCES recetas(id) ON DELETE CASCADE,
  orden                         SMALLINT NOT NULL,
  producto_codigo               TEXT     NOT NULL,   -- ej. 1.01.01.015.00
  producto_nombre               TEXT     NOT NULL,
  cantidad                      NUMERIC  NOT NULL CHECK (cantidad >= 0),
  unidad                        TEXT     NOT NULL,
  ganancia_coccion_pct          NUMERIC,
  aprovechamiento_coccion_pct   NUMERIC,
  perdida_limpieza_pct          NUMERIC,
  aprovechamiento_limpieza_pct  NUMERIC,
  perdida_descongelacion_pct    NUMERIC,
  tiempo_descongelacion         TEXT,
  cantidad_requerida            NUMERIC,
  unidad_requerida              TEXT,
  UNIQUE (receta_id, orden)
);
CREATE INDEX idx_receta_ingredientes_producto ON receta_ingredientes (producto_codigo);

-- 4) Cola de importaciones: nuevo tipo, cancelación y avance por fases
ALTER TABLE importaciones DROP CONSTRAINT importaciones_tipo_check;
ALTER TABLE importaciones ADD CONSTRAINT importaciones_tipo_check
  CHECK (tipo IN ('ingredientes', 'recetas', 'recetas_pdf'));

ALTER TABLE importaciones DROP CONSTRAINT importaciones_estado_check;
ALTER TABLE importaciones ADD CONSTRAINT importaciones_estado_check
  CHECK (estado IN ('pendiente', 'procesando', 'completada', 'fallida', 'cancelada'));

ALTER TABLE importaciones
  ADD COLUMN fase                    TEXT CHECK (fase IN ('leyendo', 'guardando')),
  ADD COLUMN paginas_total           INTEGER,
  ADD COLUMN paginas_leidas          INTEGER,
  ADD COLUMN cancelacion_solicitada  BOOLEAN NOT NULL DEFAULT false;
