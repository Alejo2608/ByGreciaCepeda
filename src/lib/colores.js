import { lashServices, browServices, microBrows, makeupServices } from '../data/services';
import { courses } from '../data/courses';

// Color suave de cada tipo de servicio para las tarjetas de la agenda del panel.
// Las clases van completas para que Tailwind las incluya en el build.
const colorPorTipo = {
  pestanas: 'bg-[#E3D7F2] ring-1 ring-mist', // morado
  cejas: 'bg-[#D4E3F4] ring-1 ring-mist', // azul
  micro: 'bg-[#E9D3BF] ring-1 ring-mist', // marrón
  maquillaje: 'bg-[#F7D3E0] ring-1 ring-mist', // rosa
  cursos: 'bg-[#D3E9D9] ring-1 ring-mist', // verde salvia
};

const tipoPorServicio = new Map([
  ...lashServices.map((s) => [s.name, 'pestanas']),
  ...browServices.map((s) => [s.name, 'cejas']),
  ...microBrows.map((s) => [s.name, 'micro']),
  ...makeupServices.map((s) => [s.name, 'maquillaje']),
  ...courses.map((c) => [c.name, 'cursos']),
]);

// Clases de fondo y borde para una cita según su servicio. Si el servicio no está en la lista, devuelve null.
export function colorDeServicio(servicio) {
  const tipo = tipoPorServicio.get(servicio);
  return tipo ? colorPorTipo[tipo] : null;
}
