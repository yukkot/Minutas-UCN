-- Fase 3: cada producto de las recetas se une a un alimento de la tabla de composición (página Ingredientes).
-- Se guarda por producto (código del PDF, o "N:" + nombre si no tiene código): se une una vez y sirve para todas las recetas.
-- gramos_unidad: peso de 1 unidad, para los productos que vienen en "UN" en vez de KG o L.
CREATE TABLE producto_alimento (
  producto        TEXT    PRIMARY KEY,
  ingrediente_id  INTEGER REFERENCES ingredientes(id) ON DELETE SET NULL,
  gramos_unidad   NUMERIC CHECK (gramos_unidad > 0)
);
