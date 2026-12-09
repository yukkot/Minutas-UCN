-- Productos que no son alimentos (envases, cubiertos, etiquetas): no se cuentan en los nutrientes.
-- NULL = automático: en el PDF del cliente los no alimentos tienen código "2." (27 productos). true/false = elegido a mano.
ALTER TABLE producto_alimento ADD COLUMN no_alimento BOOLEAN;
