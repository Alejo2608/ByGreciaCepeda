import { useEffect, useState } from 'react';
import { site } from '../data/site';
import { buildWhatsAppLink } from '../lib/whatsapp';

const links = [
  { href: '#sobre-mi', label: 'Sobre mí' },
  { href: '#servicios', label: 'Servicios' },
  { href: '#redes', label: 'Redes' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  // En el panel de admin el menú de hamburguesa no se usa: ahí va la campana de solicitudes.
  const [enAdmin, setEnAdmin] = useState(() => window.location.hash.startsWith('#admin'));

  useEffect(() => {
    const onHash = () => setEnAdmin(window.location.hash.startsWith('#admin'));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color,backdrop-filter] duration-300 ${
        open
          ? 'border-ink/5 bg-paper shadow-md'
          : scrolled
            ? 'border-ink/5 bg-paper/85 backdrop-blur-md'
            : 'border-transparent bg-transparent'
      }`}
    >
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-6">
        <a href="#inicio" className="font-firma text-3xl text-accent md:text-4xl">
          {site.name}
        </a>

        <ul className="hidden items-center gap-8 text-sm uppercase tracking-widest md:flex">
          {links.map((link) => (
            <li key={link.href}>
              {/* Línea fina que crece desde el centro al pasar el cursor. */}
              <a
                href={link.href}
                className="relative py-1 transition after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-center after:scale-x-0 after:bg-ink after:transition-transform after:duration-300 hover:text-accent hover:after:scale-x-100"
              >
                {link.label}
              </a>
            </li>
          ))}
          <li>
            <a
              href={buildWhatsAppLink('Hola Grecia, quisiera agendar una cita.')}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-ink px-5 py-2 text-paper transition hover:bg-accent"
            >
              Agendar
            </a>
          </li>
        </ul>

        <button
          type="button"
          className={`flex h-10 w-10 flex-col items-center justify-center gap-1.5 md:hidden ${enAdmin ? 'hidden' : ''}`}
          aria-label="Abrir menú"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={`h-0.5 w-6 bg-ink transition ${open ? 'translate-y-2 rotate-45' : ''}`} />
          <span className={`h-0.5 w-6 bg-ink transition ${open ? 'opacity-0' : ''}`} />
          <span className={`h-0.5 w-6 bg-ink transition ${open ? '-translate-y-2 -rotate-45' : ''}`} />
        </button>
      </nav>

      {open && (
        <ul className="fade-up flex flex-col px-6 pb-6 pt-2 text-sm uppercase tracking-widest md:hidden" style={{ animationDuration: '0.35s' }}>
          {links.map((link) => (
            <li key={link.href} className="border-b border-ink/10">
              <a href={link.href} onClick={() => setOpen(false)} className="block py-4">
                {link.label}
              </a>
            </li>
          ))}
          <li className="pt-5">
            <a
              href={buildWhatsAppLink('Hola Grecia, quisiera agendar una cita.')}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="block rounded-full bg-ink py-3.5 text-center text-paper"
            >
              Agendar por WhatsApp
            </a>
          </li>
        </ul>
      )}
    </header>
  );
}
