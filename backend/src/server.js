import { app } from './app.js';
import { env } from './config/env.js';
import { iniciarWorker, detenerWorker } from './jobs/importaciones.worker.js';
import { asegurarPlantillaBase, asegurarUnionesBase } from './services/plantillas.service.js';

const servidor = app.listen(env.port, () => {
  console.log(`API escuchando en http://localhost:${env.port}/api`);
});

// Si no hay ninguna plantilla de minuta, se crea la plantilla base (ejemplo del cliente)
asegurarPlantillaBase()
  .then((creada) => { if (creada) console.log('Plantilla base creada.'); })
  // Productos de sus recetas sin alimento: se unen con la tabla de composición (no cambia las uniones ya hechas)
  .then(() => asegurarUnionesBase())
  .then((n) => { if (n) console.log(`Plantilla base: ${n} productos unidos con su alimento.`); })
  .catch((err) => console.error('No se pudo crear la plantilla base (¿faltan migraciones? npm run migrate):', err.message));

// En desarrollo la API también procesa importaciones (EJECUTAR_WORKER=true en .env)
if (env.worker.enApi) iniciarWorker();

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, async () => {
    servidor.close();
    if (env.worker.enApi) await detenerWorker();
    process.exit(0);
  });
}
