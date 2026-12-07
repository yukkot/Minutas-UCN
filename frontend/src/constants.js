export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

// Los "id" deben coincidir con TIEMPOS y COMPONENTES de backend/src/services/menus.service.js.
// porcentaje: distribución de energía del manual (p. 25); la colación no tiene valor sugerido.
// porDefecto: componentes marcados al elegir el tiempo de comida.
export const TIEMPOS = [
  { id: 'desayuno', nombre: 'Desayuno', porcentaje: 20,
    componentes: ['porcion_liquida', 'porcion_solida', 'acompanamiento'], porDefecto: ['porcion_liquida', 'porcion_solida'] },
  { id: 'almuerzo', nombre: 'Almuerzo', porcentaje: 40,
    componentes: ['sopa', 'entrada', 'principal', 'acompanamiento', 'postre', 'bebestible'], porDefecto: ['entrada', 'principal', 'acompanamiento', 'postre'] },
  { id: 'once', nombre: 'Once', porcentaje: 15,
    componentes: ['porcion_liquida', 'porcion_solida', 'acompanamiento'], porDefecto: ['porcion_liquida', 'porcion_solida'] },
  { id: 'cena', nombre: 'Cena', porcentaje: 25,
    componentes: ['sopa', 'entrada', 'principal', 'acompanamiento', 'postre', 'bebestible'], porDefecto: ['entrada', 'principal', 'acompanamiento', 'postre'] },
  { id: 'colacion', nombre: 'Colación', porcentaje: null, componentes: ['colacion'], porDefecto: ['colacion'] },
];

export const COMPONENTES = {
  porcion_liquida: 'Porción líquida',
  porcion_solida: 'Porción sólida',
  acompanamiento: 'Acompañamiento',
  sopa: 'Sopa o crema',
  entrada: 'Entrada',
  principal: 'Plato principal',
  postre: 'Postre',
  bebestible: 'Bebestible',
  colacion: 'Colación',
};

// Servicios entregados (manual, p. 3); "Otro" permite escribir uno nuevo
export const SERVICIOS = ['Industrial', 'Universitario', 'Minera', 'Hospitalario', 'Escolar'];

// Zonas de estacionalidad del manual (pp. 7-8)
export const ZONAS = [
  { id: 'norte_grande', nombre: 'Norte Grande' },
  { id: 'norte_chico', nombre: 'Norte Chico' },
  { id: 'centro', nombre: 'Centro' },
  { id: 'sur', nombre: 'Sur' },
];

// Tipos de minuta según periodicidad (manual, pp. 10-12)
export const TIPOS_MINUTA = [
  { id: 'fija', nombre: 'Fija' },
  { id: 'variable', nombre: 'Variable' },
  { id: 'ciclica', nombre: 'Cíclica' },
];

export const DIAS_SERVICIO = [
  { valor: 5, nombre: 'Lunes a viernes' },
  { valor: 6, nombre: 'Lunes a sábado' },
  { valor: 7, nombre: 'Todos los días' },
];
