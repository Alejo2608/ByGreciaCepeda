import { site } from '../data/site';
import { categories } from '../data/categories';

const hours = [
  { days: 'Lunes a sábado', time: '8:00 AM – 6:00 PM' },
  { days: 'Maquillaje', time: '6:00 AM – 8:00 PM' },
  { days: 'Domingo', time: 'Solo maquillaje y cursos' },
];

// Encabezado de cada columna, con la línea decorativa que usa el resto de la página.
function Heading({ children }) {
  return (
    <p className="flex items-center gap-3 text-xs uppercase tracking-[0.25em]">
      <span aria-hidden="true" className="h-px w-6 bg-ink/50" />
      {children}
    </p>
  );
}

export default function Footer() {
  return (
    <footer className="border-t border-mist bg-paper px-6 pb-8 pt-14 text-ink md:px-10 md:pt-16">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-3 md:gap-6">
        <div>
          <p className="font-firma text-4xl leading-none text-accent">{site.name}</p>
          <p className="mt-2 text-xs leading-relaxed text-ink/75">
            Lashista, maquilladora y educadora. Trujillo, Venezuela.
          </p>
          <p className="mt-3 text-xs leading-relaxed">
            {site.address.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </p>
        </div>

        <div>
          <Heading>Explorar</Heading>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {categories.map((category) => (
              <li key={category.id}>
                <a href={`#${category.id}`} className="transition hover:text-accent">
                  {category.pageTitle}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <Heading>Horario</Heading>
          <ul className="mt-3 space-y-2 text-sm">
            {hours.map((item) => (
              <li key={item.days}>
                <span className="text-ink/60">{item.days}: </span>
                <span>{item.time}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-12 max-w-6xl border-t border-ink/15 pt-6 text-xs text-ink/50">
        <div className="flex w-full flex-col items-center gap-2 text-center sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} {site.name}. Todos los derechos reservados.</p>
          <a
            href="https://www.bremo.lat"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Sitio creado por Bremo, visitar bremo.lat"
            className="flex items-center justify-center gap-2 font-semibold text-[#111] transition hover:opacity-80"
          >
            Sitio creado por
            <span className="inline-flex items-baseline text-[22px] font-extrabold tracking-[-0.02em] text-[#111]" style={{ fontFamily: "Manrope, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif", WebkitTextStroke: "0.8px #111" }}>
              Bremo
              <span aria-hidden="true" className="ml-[0.06em] inline-block h-[0.58em] w-[0.58em] rounded-full bg-[#f97316]" />
            </span>
          </a>
        </div>
      </div>
    </footer>
  );
}
