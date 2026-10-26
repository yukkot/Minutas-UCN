-- Edición manual de recetas: un ingrediente agregado a mano puede no tener código del sistema de producción.
ALTER TABLE receta_ingredientes ALTER COLUMN producto_codigo DROP NOT NULL;
