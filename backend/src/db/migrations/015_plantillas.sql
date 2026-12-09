-- Plantillas: minutas guardadas como base. Una minuta nueva puede partir de una plantilla,
-- que se recorta según su configuración (días, tiempos, componentes y opciones).
ALTER TABLE menus ADD COLUMN es_plantilla BOOLEAN NOT NULL DEFAULT false;
