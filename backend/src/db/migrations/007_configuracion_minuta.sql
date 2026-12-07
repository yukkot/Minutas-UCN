-- Configuración de la minuta (pasos 1 a 5 del manual de planificación).
-- Los menús de prueba anteriores se descartan.
DELETE FROM menus;

-- dias = días de servicio por semana (5, 6 o 7)
ALTER TABLE menus DROP CONSTRAINT menus_dias_check;
ALTER TABLE menus
  ADD CONSTRAINT menus_dias_check CHECK (dias IN (5, 6, 7)),
  ADD COLUMN semanas      SMALLINT NOT NULL DEFAULT 1 CHECK (semanas BETWEEN 1 AND 12),
  ADD COLUMN fecha_inicio DATE,
  ADD COLUMN servicio     TEXT,
  ADD COLUMN kcal         NUMERIC  CHECK (kcal > 0),
  -- [{ id, porcentaje, componentes: [] }] en el orden del día
  ADD COLUMN tiempos      JSONB    NOT NULL DEFAULT '[]',
  ADD COLUMN opciones     SMALLINT NOT NULL DEFAULT 1 CHECK (opciones BETWEEN 1 AND 4),
  ADD COLUMN tipo_minuta  TEXT     CHECK (tipo_minuta IN ('fija', 'variable', 'ciclica')),
  ADD COLUMN ciclo_dias   SMALLINT CHECK (ciclo_dias > 0),
  ADD COLUMN zona         TEXT     CHECK (zona IN ('norte_grande', 'norte_chico', 'centro', 'sur')),
  ADD COLUMN alergias     TEXT;

-- dia = posición del día de servicio dentro de la minuta (0 = primer día)
ALTER TABLE menu_items
  DROP CONSTRAINT menu_items_dia_check,
  DROP CONSTRAINT menu_items_tiempo_check;
ALTER TABLE menu_items
  ADD CONSTRAINT menu_items_dia_check CHECK (dia BETWEEN 0 AND 83),
  ADD CONSTRAINT menu_items_tiempo_check CHECK (tiempo IN ('desayuno', 'almuerzo', 'once', 'cena', 'colacion'));
