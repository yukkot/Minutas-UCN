-- Fase 1 y 2: categorías con palabras clave, reglas de frecuencia por minuta
-- y casillas de la grilla por componente y opción.

-- Categoría de alimentos o preparaciones. Una receta pertenece a la categoría si su nombre
-- (o sus ingredientes) contiene alguna palabra, y ninguna de las palabras a excluir.
-- Solo cuenta cuando la receta está puesta en el componente de la categoría.
CREATE TABLE categorias (
  id                SERIAL   PRIMARY KEY,
  nombre            TEXT     NOT NULL UNIQUE,
  componente        TEXT     NOT NULL CHECK (componente IN
                      ('porcion_liquida', 'porcion_solida', 'acompanamiento', 'sopa', 'entrada', 'principal', 'postre', 'bebestible', 'colacion')),
  palabras          TEXT[]   NOT NULL DEFAULT '{}',
  excluir           TEXT[]   NOT NULL DEFAULT '{}',
  buscar_en         TEXT     NOT NULL DEFAULT 'nombre' CHECK (buscar_en IN ('nombre', 'ingredientes', 'ambos')),
  -- valores sugeridos para las reglas de una minuta nueva
  veces             SMALLINT CHECK (veces >= 0),
  limite            TEXT     CHECK (limite IN ('min', 'max')),
  periodo           TEXT     NOT NULL DEFAULT 'mes' CHECK (periodo IN ('semana', 'mes')),
  orden             INTEGER  NOT NULL DEFAULT 0
);

-- Corrección manual: la receta está (true) o no está (false) en la categoría, sin importar las palabras
CREATE TABLE receta_categorias (
  receta_id     INTEGER NOT NULL REFERENCES recetas(id) ON DELETE CASCADE,
  categoria_id  INTEGER NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
  incluida      BOOLEAN NOT NULL,
  PRIMARY KEY (receta_id, categoria_id)
);

-- Reglas de frecuencia de cada minuta (fase 1)
CREATE TABLE menu_reglas (
  menu_id       INTEGER  NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
  categoria_id  INTEGER  NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
  veces         SMALLINT NOT NULL CHECK (veces >= 0),
  limite        TEXT     NOT NULL CHECK (limite IN ('min', 'max')),
  periodo       TEXT     NOT NULL CHECK (periodo IN ('semana', 'mes')),
  PRIMARY KEY (menu_id, categoria_id)
);

-- Cada casilla de la grilla: día × tiempo × componente × opción
ALTER TABLE menu_items
  ADD COLUMN componente TEXT     NOT NULL DEFAULT 'principal',
  ADD COLUMN opcion     SMALLINT NOT NULL DEFAULT 1 CHECK (opcion BETWEEN 1 AND 4);
ALTER TABLE menu_items DROP CONSTRAINT menu_items_pkey;
ALTER TABLE menu_items ADD PRIMARY KEY (menu_id, dia, tiempo, componente, opcion);

-- Categorías y frecuencias de ejemplo del cliente; las palabras clave son una sugerencia para revisar.
INSERT INTO categorias (orden, componente, nombre, palabras, excluir, buscar_en, veces, limite) VALUES
  (1,  'entrada', 'Verduras en general', '{ENSALADA,REPOLLO,PEPINO,ZANAHORIA,BETARRAGA,CHOCLO,APIO,COLIFLOR,BROCOLI,CEBOLLA,ZAPALLITO,POROTO VERDE}', '{}', 'nombre', 13, 'max'),
  (2,  'entrada', 'Tomate', '{TOMATE}', '{}', 'nombre', 4, 'min'),
  (3,  'entrada', 'Verduras de hojas', '{LECHUGA,ESPINACA,ACELGA,RUCULA,BERRO}', '{}', 'nombre', 3, 'min'),
  (4,  'entrada', 'Jugo de limón (como aderezo)', '{LIMON}', '{}', 'ingredientes', 20, 'max'),
  (5,  'entrada', 'Aceite', '{ACEITE}', '{}', 'ingredientes', 20, 'max'),
  (6,  'entrada', 'Sal', '{SAL}', '{}', 'ingredientes', 20, 'max'),
  (7,  'principal', 'Carne de vacuno', '{VACUNO,CHURRASCO,POSTA,ALBONDIGA,BOLOGNESA,CARNE MOLIDA}', '{}', 'nombre', 1, 'min'),
  (8,  'principal', 'Carne de ave', '{AVE,POLLO,PAVO,GALLINA,TRUTRO,PECHUGA}', '{}', 'nombre', 3, 'min'),
  (9,  'principal', 'Carne de cerdo', '{CERDO,CHULETA,COSTILLAR}', '{}', 'nombre', 1, 'min'),
  (10, 'principal', 'Pescado filete congelado', '{PESCADO FILETE,FILETE DE PESCADO,MERLUZA,REINETA,TILAPIA}', '{}', 'nombre', 1, 'min'),
  (11, 'principal', 'Pescado trozo, lomo o pulpa', '{JUREL,SALMON,CORVINA}', '{}', 'nombre', 1, 'min'),
  (12, 'principal', 'Pescado preelaborado', '{PESCADO APANADO,NUGGET DE PESCADO}', '{}', 'nombre', 1, 'min'),
  (13, 'principal', 'Atún', '{ATUN}', '{}', 'nombre', 2, 'min'),
  (14, 'principal', 'Mariscos o algas', '{MARISCO,CHORITO,ALMEJA,CAMARON,CALAMAR,ALGA,MACHA,JAIBA}', '{}', 'nombre', 1, 'max'),
  (15, 'principal', 'Leguminosas', '{POROTO,LENTEJA,GARBANZO}', '{POROTO VERDE}', 'nombre', 5, 'max'),
  (16, 'acompanamiento', 'Arroz blanco o integral', '{ARROZ}', '{}', 'nombre', 4, 'max'),
  (17, 'acompanamiento', 'Pasta blanca o integral', '{FIDEO,TALLARIN,ESPIRAL,PASTA,SPAGHETTI,CORBATITA,MACARRON}', '{TRICOLOR}', 'nombre', 2, 'max'),
  (18, 'acompanamiento', 'Pasta tricolor', '{TRICOLOR}', '{}', 'nombre', 2, 'min'),
  (19, 'acompanamiento', 'Papas natural o preelaboradas', '{PAPA}', '{ESCAMA,INSTANTANEO}', 'nombre', 2, 'min'),
  (20, 'acompanamiento', 'Papas en escama', '{ESCAMA,INSTANTANEO}', '{}', 'nombre', 1, 'max'),
  (21, 'acompanamiento', 'Verduras en guiso', '{GUISO,CARBONADA,CALDILLO,ESTOFADO,CAZUELA}', '{}', 'nombre', 2, 'max'),
  (22, 'acompanamiento', 'Verduras en tortilla, budín o apanado', '{TORTILLA,BUDIN,PASTEL,TARTA,CROQUETA}', '{}', 'nombre', 1, 'max'),
  (23, 'acompanamiento', 'Verduras asadas', '{VERDURAS ASADAS,VERDURA ASADA}', '{}', 'nombre', 1, 'max'),
  (24, 'postre', 'Fruta natural', '{FRUTA,MANZANA,PERA,PLATANO,NARANJA,MANDARINA,SANDIA,MELON,DURAZNO,KIWI,FRUTILLA,UVA,MACEDONIA}', '{PURE,YOGURT,JALEA,CONSERVA}', 'nombre', 10, 'min'),
  (25, 'postre', 'Puré de fruta', '{PURE}', '{}', 'nombre', 7, 'min'),
  (26, 'postre', 'Postre de leche', '{ARROZ CON LECHE,LECHE ASADA,SEMOLA,FLAN,LECHE NEVADA,NATILLA}', '{}', 'nombre', 2, 'max'),
  (27, 'postre', 'Yogurt', '{YOGURT,YOGHURT}', '{}', 'nombre', 1, 'min');
