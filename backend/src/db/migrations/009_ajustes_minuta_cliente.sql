-- Ajustes tras probar la minuta del cliente (prueba1).

-- 1) Una categoría puede contar en varios componentes (ej. leguminosas en principal o acompañamiento)
ALTER TABLE categorias ADD COLUMN componentes TEXT[];
UPDATE categorias SET componentes = ARRAY[componente];
ALTER TABLE categorias
  ALTER COLUMN componentes SET NOT NULL,
  ADD CONSTRAINT categorias_componentes_check CHECK (
    cardinality(componentes) > 0 AND componentes <@ ARRAY['porcion_liquida', 'porcion_solida', 'acompanamiento', 'sopa',
      'entrada', 'principal', 'postre', 'bebestible', 'colacion']::TEXT[]),
  DROP COLUMN componente;

-- 2) Minuta: entradas por día (1 o 2) y días sin repetir plato principal o acompañamiento (0 = no revisar)
ALTER TABLE menus
  ADD COLUMN entradas         SMALLINT NOT NULL DEFAULT 1 CHECK (entradas BETWEEN 1 AND 2),
  ADD COLUMN dias_sin_repetir SMALLINT NOT NULL DEFAULT 5 CHECK (dias_sin_repetir BETWEEN 0 AND 84);

-- 3) Palabras clave revisadas por Anais
UPDATE categorias SET componentes = '{entrada,principal,acompanamiento}' WHERE nombre = 'Leguminosas';
UPDATE categorias SET componentes = '{principal,acompanamiento}', palabras = palabras || '{RAVIOL}'::TEXT[]
  WHERE nombre = 'Pasta blanca o integral';
UPDATE categorias SET componentes = '{principal,acompanamiento}' WHERE nombre = 'Pasta tricolor';
UPDATE categorias SET palabras = palabras || '{PABELLON,CHARQUICAN}'::TEXT[] WHERE nombre = 'Carne de vacuno';
UPDATE categorias SET palabras = palabras || '{PESCADO CONSERVA,PESCADO EN CONSERVA}'::TEXT[]
  WHERE nombre = 'Pescado trozo, lomo o pulpa';
INSERT INTO categorias (orden, componentes, nombre, palabras, excluir) VALUES
  ((SELECT MAX(orden) + 1 FROM categorias), '{principal,acompanamiento}', 'Cereales y granos',
    '{MOTE,CUSCUS,COUS COUS,HUMITA,QUINOA,TRIGO,POLENTA}', '{HUESILLO}'),
  ((SELECT MAX(orden) + 2 FROM categorias), '{principal}', 'Huevo', '{HUEVO,OMELETTE}', '{}');
