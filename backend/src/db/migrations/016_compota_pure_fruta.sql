-- Puré de fruta: en el catálogo de recetas se llama "compota" (ej. "FRUTA - COMPOTA DE MANZANA").
UPDATE categorias SET palabras = palabras || '{COMPOTA}'::TEXT[] WHERE nombre = 'Puré de fruta';
