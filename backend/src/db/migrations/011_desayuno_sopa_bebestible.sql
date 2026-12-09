-- Categorías de desayuno/once (frecuencias de nivel Básica de la estructura JUNAEB enviada por el cliente),
-- sopa y bebestible (sin regla sugerida). Sin ellas, "Completar automáticamente" deja esas filas vacías.
-- Los agregados del pan se cuentan en la porción sólida: "PAN+PALTA" exige las dos palabras en el nombre.
INSERT INTO categorias (orden, componentes, nombre, palabras, excluir, veces, limite, periodo) VALUES
  (101, '{porcion_liquida}', 'Leche líquida', '{LECHE,CHOCOLATADA,YOGURT LIQUIDO}',
    '{FORMULA,ARROZ CON LECHE,SEMOLA,NATILLA,NEVADA,ASADA,MAICENA,POSTRE,FLAN,MANJAR,PORRIDGE,DESH,TRES LECHES,PAN DE PASCUA,LECHE COND}', 9, 'min', 'mes'),
  (102, '{porcion_liquida}', 'Fórmula láctea saborizada', '{FORMULA}', '{}', 11, 'max', 'mes'),
  (103, '{porcion_liquida}', 'Infusión, té o café', '{TE,CAFE,INFUSION}', '{}', NULL, NULL, 'mes'),
  (104, '{porcion_solida}', 'Pan blanco', '{PAN,HALLULLA,MARRAQUETA,SAND,HOT ROLL,PANINI}', '{INTEGRAL,PAN INT,PAN DE PASCUA,MASA}', 10, 'max', 'mes'),
  (105, '{porcion_solida}', 'Pan integral', '{PAN INTEGRAL,PAN INT,SAND+INTEGRAL}', '{}', 6, 'min', 'mes'),
  (106, '{porcion_solida}', 'Cereales', '{CEREAL,AVENA,GRANOLA,CORN FLAKES,PORRIDGE}', '{}', 4, 'min', 'mes'),
  (107, '{porcion_solida}', 'Agregado: huevo', '{HUEVO REVUELTO,HUEVO DURO,OMELETTE,PAN+HUEVO,SAND+HUEVO}', '{}', 4, 'min', 'mes'),
  (108, '{porcion_solida}', 'Agregado: tomate', '{PAN+TOMATE,SAND+TOMATE,HUEVO+TOMATE}', '{}', 2, 'max', 'mes'),
  (109, '{porcion_solida}', 'Agregado: queso', '{PAN+QUESO,SAND+QUESO,PAN+QUESILLO,SAND+QUESILLO,HUEVO+QUESO}', '{}', 3, 'min', 'mes'),
  (110, '{porcion_solida}', 'Agregado: pechuga de pavo o pollo', '{PAN+PAVO,SAND+PAVO,PAN+POLLO,SAND+POLLO,SAND+AVE}', '{}', 2, 'min', 'mes'),
  (111, '{porcion_solida}', 'Agregado: palta', '{PAN+PALTA,SAND+PALTA,DESAYUNO+PALTA}', '{}', 1, 'min', 'mes'),
  (112, '{porcion_solida}', 'Agregado: miel', '{PAN+MIEL,SAND+MIEL}', '{}', 1, 'max', 'mes'),
  (113, '{porcion_solida}', 'Agregado: mermelada o membrillo', '{MERMELADA,MEMBRILLO}', '{}', 3, 'max', 'mes'),
  (114, '{sopa}', 'Sopa o crema', '{SOPA,CREMA DE,CONSOME,CALDO}', '{}', NULL, NULL, 'mes'),
  (115, '{bebestible}', 'Agua o jugo', '{AGUA,JUGO,REFRESCO,BEBIDA}', '{AL JUGO,JUGO DE LIMON}', NULL, NULL, 'mes');

-- Fruta natural: en el PDF se llaman "FRUTA KIWI", y en la minuta del cliente "MANZANA TROZADA".
-- Con nombres de frutas sueltos entraban platos como "Lomo de cerdo a la naranja".
UPDATE categorias SET
  palabras = '{FRUTA,MACEDONIA,TROZADA,TROZADO,PICADA,PICADO,KIWI}',
  excluir = '{PURE,YOGURT,JALEA,CONSERVA,COMPOTA,LECHE,MOUSSE,BAVAROIS,KUCHEN,TORTA,HELADO,QUEQUE,DESH,MERMELADA,SACHET,JUGO,NECTAR,SALSA,TARTALETA,PIE,CARNE,VACUNO,CERDO,POLLO,PAVO,AVE,PESCADO,ATUN,ENS,ENSALADA,CEBOLLA,AGUA}'
  WHERE nombre = 'Fruta natural';
-- Puré de fruta: solo nombres concretos (con "PURE" solo entraban purés de papa)
UPDATE categorias SET palabras = '{PURE DE MANZANA,PURE DE PERA,PURE DE DURAZNO,PURE DE PLATANO,PURE DE FRUTA}'
  WHERE nombre = 'Puré de fruta';
