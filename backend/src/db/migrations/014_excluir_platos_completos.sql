-- Ajuste de palabras clave tras revisar fichas reales: entraban platos que no son de ese componente.
-- Entradas con tomate o verduras: no platos con carne, huevo o pasta.
UPDATE categorias SET excluir = excluir || '{HUEVO,VACUNO,POLLO,AVE,CERDO,PAVO,PESCADO,MERLUZA,SALMON,SALSA,SPAGHETTI,ARROZ,SAND,COL PAN,TAPADITO,COUS COUS}'::TEXT[]
  WHERE nombre IN ('Tomate', 'Verduras en general');
-- Verduras en guiso (acompañamiento): no cazuelas o guisos con carne, que son plato completo.
UPDATE categorias SET excluir = excluir || '{VACUNO,POLLO,AVE,CERDO,PAVO,PESCADO,MERLUZA,CORDERO,MARISCO,ATUN,TAPAPECHO,ALBONDIGA,CARNE}'::TEXT[]
  WHERE nombre = 'Verduras en guiso';
-- Carnes en plato principal: no sándwiches ni colaciones.
UPDATE categorias SET excluir = excluir || '{SAND,COL PAN,HOT ROLL,PANINI}'::TEXT[]
  WHERE nombre IN ('Carne de vacuno', 'Carne de ave', 'Carne de cerdo', 'Huevo');
