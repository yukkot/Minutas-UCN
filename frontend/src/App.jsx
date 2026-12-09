import { NavLink, Navigate, Route, Routes } from 'react-router';
import CargarDatos from './pages/CargarDatos.jsx';
import Ingredientes from './pages/Ingredientes.jsx';
import Recetas from './pages/Recetas.jsx';
import MenuSemanal from './pages/MenuSemanal.jsx';
import Categorias from './pages/Categorias.jsx';

const SECCIONES = [
  { ruta: '/cargar', nombre: 'Cargar datos' },
  { ruta: '/ingredientes', nombre: 'Ingredientes' },
  { ruta: '/recetas', nombre: 'Recetas' },
  { ruta: '/categorias', nombre: 'Categorías' },
  { ruta: '/menu', nombre: 'Minuta' },
];

export default function App() {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">Planificador de Minutas</span>
          <nav aria-label="Secciones">
            {SECCIONES.map((s) => (
              <NavLink key={s.ruta} to={s.ruta}>{s.nombre}</NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/cargar" replace />} />
          <Route path="/cargar" element={<CargarDatos />} />
          <Route path="/ingredientes" element={<Ingredientes />} />
          <Route path="/recetas" element={<Recetas />} />
          <Route path="/categorias" element={<Categorias />} />
          <Route path="/menu" element={<MenuSemanal />} />
          <Route path="*" element={<p className="empty">Página no encontrada.</p>} />
        </Routes>
      </main>
    </>
  );
}
