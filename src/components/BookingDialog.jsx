import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { buildWhatsAppLink } from '../lib/whatsapp';
import { createReserva } from '../lib/reservas';
import {
  addDays,
  bloqueSlotIds,
  dayTimes,
  durationMinutes,
  enHorario,
  esDomingoDeDiciembre,
  formatFecha,
  formatHour,
  isBookableDay,
  isBreakTime,
  maxBookingISO,
  slotIdsFor,
  todayISO,
} from '../lib/schedule';

import Calendar from './Calendar';

const questions = [
  { key: 'piel', label: '¿Qué tipo de piel consideras que eres?', message: '¿Qué tipo de piel consideras que eres?', options: ['Grasa', 'Seca', 'Mixta'] },
  { key: 'acabado', label: '¿Prefieres el acabado Mate o Glow?', message: '¿Prefieres el acabado Mate o Glow?', options: ['Mate', 'Glow'] },
  { key: 'pestanas', label: '¿Cómo prefieres las pestañas?', message: '¿Cómo prefieres las pestañas?', options: ['Naturales', 'Glamurosa'] },
  { key: 'labios', label: '¿Cómo prefieres esos labios?', message: '¿Cómo prefieres los labios?', options: ['Mate', 'Gloss'] },
  { key: 'color', label: '¿Qué color o tono?', message: '¿Qué color o tono?', options: ['Nude / Tierra', 'Rojos / Cereza'] },
  {
    key: 'rubores',
    label: 'Tienes preferencia por:',
    message: '¿Tienes preferencia por Rubores en tonos?',
    options: ['Rubores rosa pálido / fucsia', 'Rubores bronceados / terracota', 'Rubores peach coral (naranjas)'],
  },
];

const emptyForm = { telefono: '', instagram: '', piel: '', acabado: '', pestanas: '', labios: '', color: '', rubores: '', extra: '' };

const inputClass = 'mt-2 w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-sm outline-none focus:border-ink';

// Reserva en dos pasos: 1) nombre, fecha y hora; 2) teléfono y datos. Al enviar, la hora queda apartada
// como pendiente y se muestra el enlace para mandarle la solicitud a Grecia por WhatsApp.
// Los cursos (service.bloque) no eligen hora: ocupan la misma franja en cada uno de sus días.
export default function BookingDialog({ open, onClose, service, preferences = false, allowSunday = false, withAddon = false }) {
  const [step, setStep] = useState(1);
  const [nombre, setNombre] = useState('');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  // Turnos ocupados del día elegido. Se guardan con su fecha para no usar los de otro día.
  const [slots, setSlots] = useState({ fecha: '', ids: new Set(), error: false });
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const [apartando, setApartando] = useState(false);
  const [apartado, setApartado] = useState(false);
  // Epilación: la clienta elige entre epilación con henna (10 USD) o solo epilación con diseño (6 USD).
  const [variante, setVariante] = useState('henna');
  const formRef = useRef(null);
  // Después del primer intento de continuar se marcan en rojo los datos que faltan.
  const [intentoPaso1, setIntentoPaso1] = useState(false);
  const [intentoPaso2, setIntentoPaso2] = useState(false);
  const esEpilacion = service.name === 'Epilación con henna';
  const svcBase = esEpilacion && variante === 'diseno' ? { ...service, name: 'Epilación con diseño', price: '6 USD' } : service;
  // Pestañas: se puede sumar una epilación sin cambiar el tiempo de la cita (las 2 horas siguen igual).
  const [addon, setAddon] = useState('ninguna');
  const ADICIONALES = {
    henna: { nombre: 'Epilación con henna', precio: 10 },
    diseno: { nombre: 'Epilación con diseño', precio: 6 },
    lamination: { nombre: 'Brows lamination', precio: 25 },
  };
  const extra = withAddon && addon !== 'ninguna' ? ADICIONALES[addon] : null;
  const svc = extra
    ? { ...svcBase, price: `${parseFloat(svcBase.price) + extra.precio} USD`, adicional: extra.nombre }
    : svcBase;
  const bloque = service.bloque;
  const minutes = durationMinutes(service.duration);
  // Maquillaje atiende 24 y 31 de diciembre; maquillaje y cursos atienden los domingos.
  const openDay = (d) => isBookableDay(d, { makeup: preferences, sunday: allowSunday });
  const diasDelCurso = (f) => Array.from({ length: bloque ? bloque.dias : 1 }, (_, i) => addDays(f, i));

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Turnos ocupados de las próximas 3 semanas, para desactivar en el calendario los días sin horarios.
  // Hasta que llegan los turnos, ningún día se puede elegir (null = todavía cargando).
  const [rango, setRango] = useState(null);
  const [errorRango, setErrorRango] = useState(false);
  // Cuenta los intentos de carga: si falla, se reintenta solo un par de veces antes de mostrar el error.
  const [intentoRango, setIntentoRango] = useState(0);
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    let reintento;
    getDocs(query(collection(db, 'slots'), where('fecha', '>=', todayISO()), where('fecha', '<=', maxBookingISO())))
      .then((snap) => {
        if (!cancelled) {
          setRango(new Set(snap.docs.map((d) => d.id)));
          setErrorRango(false);
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (intentoRango < 2) reintento = setTimeout(() => setIntentoRango((n) => n + 1), 1500);
        else setErrorRango(true);
      });
    return () => {
      cancelled = true;
      clearTimeout(reintento);
    };
  }, [open, intentoRango]);

  const reintentarCalendario = () => {
    setRango(null);
    setErrorRango(false);
    setIntentoRango(0);
  };

  // Turnos ya ocupados o apartados de la fecha elegida (y de los días siguientes, si es un curso).
  useEffect(() => {
    if (!fecha || !isBookableDay(fecha, { makeup: preferences, sunday: allowSunday })) return undefined;
    const dias = bloque ? Array.from({ length: bloque.dias }, (_, i) => addDays(fecha, i)) : [fecha];
    let cancelled = false;
    getDocs(query(collection(db, 'slots'), where('fecha', 'in', dias)))
      .then((snap) => {
        if (!cancelled) setSlots({ fecha, ids: new Set(snap.docs.map((d) => d.id)), error: false });
      })
      .catch(() => {
        if (!cancelled) setSlots({ fecha, ids: new Set(), error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [fecha, bloque, preferences, allowSunday]);

  // Mientras llegan los horarios del día elegido no se muestra ninguna hora.
  const cargando = Boolean(fecha) && openDay(fecha) && slots.fecha !== fecha;
  const errorCarga = slots.fecha === fecha && slots.error;
  const busy = slots.fecha === fecha ? slots.ids : new Set();

  // Horas que todavía se pueden reservar en un día, dados los turnos ocupados de ese día.
  const horasDelDia = (f, ocupados) => {
    if (!f || !openDay(f)) return [];
    const now = new Date();
    const isToday = f === todayISO();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (bloque) {
      const libre =
        diasDelCurso(f).every((d) => openDay(d)) &&
        !esDomingoDeDiciembre(f) &&
        bloqueSlotIds(f, bloque).every((id) => !ocupados.has(id));
      return libre && (!isToday || bloque.inicio > nowHHMM) ? [bloque.inicio] : [];
    }
    return dayTimes(preferences).filter(
      (h) =>
        !isBreakTime(h) &&
        enHorario(h, minutes, f, preferences) &&
        (!isToday || h > nowHHMM) &&
        slotIdsFor(f, h, minutes).every((id) => !ocupados.has(id)),
    );
  };

  const availableTimes = slots.fecha === fecha ? horasDelDia(fecha, busy) : [];

  // Todas las horas del día (sin el almuerzo); las no disponibles se muestran tachadas.
  const horasConEstado = (f, ocupados) => {
    if (!f || !openDay(f) || bloque) return [];
    const now = new Date();
    const isToday = f === todayISO();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return dayTimes(preferences)
      .filter((h) => !isBreakTime(h))
      .map((h) => ({
        h,
        libre:
          enHorario(h, minutes, f, preferences) &&
          (!isToday || h > nowHHMM) &&
          slotIdsFor(f, h, minutes).every((id) => !ocupados.has(id)),
      }));
  };

  // Para los cursos la hora es siempre la de inicio de la franja.
  const selected = bloque ? (availableTimes[0] ?? '') : hora;

  if (!open) return null;

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // Texto de fecha y hora para mostrar y para el mensaje de WhatsApp.
  const fechaTexto = () => {
    if (!bloque) return `${formatFecha(fecha)} a las ${formatHour(selected)}`;
    const dias = diasDelCurso(fecha).map(formatFecha);
    return `${dias.join(' y ')}, de ${formatHour(bloque.inicio)} a ${formatHour(bloque.fin)}`;
  };

  // Datos del paso 1 que todavía faltan. Se marcan en rojo después de intentar continuar.
  const faltantes = [
    !nombre.trim() && 'nombre',
    !form.telefono.trim() && 'teléfono',
    !fecha && 'fecha',
    !selected && (bloque ? 'horario' : 'hora'),
  ].filter(Boolean);
  const marcarFalta = (campo) => intentoPaso1 && faltantes.includes(campo);

  const goToStep2 = () => {
    setIntentoPaso1(true);
    if (faltantes.length > 0) {
      setError(`Falta: ${faltantes.join(', ')}.`);
      return;
    }
    setError('');
    // Solo maquillaje tiene encuesta y datos extra; los demás servicios se envían de una vez.
    if (preferences) setStep(2);
    else send();
  };

  const buildMessage = () => {
    const details = [
      'Estos son mis datos para reservar',
      `•Nombre: ${nombre.trim()}`,
      `•Teléfono: ${form.telefono.trim()}`,
      form.instagram.trim() && `•Usuario de Instagram: ${form.instagram.trim()}`,
      `•Fecha: ${fechaTexto()}`,
      '—————————————————',
    ]
      .filter(Boolean)
      .join('\n');
    const prefs = preferences
      ? 'Encuesta de Preferencias\n\n' + questions.map((q) => `•${q.message}\nRespuesta: ${form[q.key]}`).join('\n\n')
      : '';
    const extraTexto = form.extra.trim() && `Datos adicionales que desees añadir en tu servicio⬇️\n${form.extra.trim()}`;
    return [
      `Hola Grecia✨quiero agendar contigo un ${svc.name}${svc.adicional ? ` + ${svc.adicional}` : ''} (${svc.price})`,
      details,
      prefs,
      extraTexto,
    ]
      .filter(Boolean)
      .join('\n\n');
  };

  // Solo prepara la solicitud y el mensaje. El horario se aparta cuando la clienta toca el botón de WhatsApp,
  // así un horario no se ocupa si nunca envía el mensaje.
  const send = () => {
    setError('');
    const data = {
      servicio: svc.name,
      ...(svc.adicional ? { adicional: svc.adicional } : {}),
      precio: svc.price,
      duracion: service.duration,
      fecha,
      hora: selected,
      nombre: nombre.trim(),
      telefono: form.telefono.trim(),
      instagram: form.instagram.trim(),
      preferencias: preferences ? Object.fromEntries(questions.map((q) => [q.key, form[q.key]])) : null,
      datos: form.extra.trim(),
      estado: 'pendiente',
    };
    const slotIds = bloque ? bloqueSlotIds(fecha, bloque) : slotIdsFor(fecha, selected, minutes);
    const message = buildMessage();
    setSent({ message, link: buildWhatsAppLink(message), data, slotIds });
  };

  // Aparta el horario y abre WhatsApp. Sin enviar el mensaje, el horario sigue libre.
  const enviarPorWhatsApp = async (e) => {
    e.preventDefault();
    if (apartando) return;
    if (apartado) {
      window.location.href = sent.link;
      return;
    }
    // En el navegador se abre la ventana durante el toque; así no la bloquea después de guardar.
    const instalada = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const ventana = instalada ? null : window.open('', '_blank');
    setApartando(true);
    setError('');
    try {
      await createReserva(sent.data, sent.slotIds);
      setApartado(true);
      if (ventana) {
        ventana.opener = null;
        ventana.location.href = sent.link;
      } else {
        window.location.href = sent.link;
      }
    } catch (err) {
      ventana?.close();
      if (err.message === 'ocupado') {
        setError('Ese horario acaba de ocuparse. Elige otro, por favor.');
        setSent(null);
        setHora('');
        setStep(1);
      } else {
        setError('No pudimos apartar tu horario. Intenta de nuevo.');
      }
    } finally {
      setApartando(false);
    }
  };

  // Preguntas de la encuesta (maquillaje) que todavía no tienen respuesta.
  const sinResponder = preferences ? questions.filter((q) => !form[q.key]) : [];

  const submit = (e) => {
    e.preventDefault();
    setIntentoPaso2(true);
    if (sinResponder.length > 0) {
      setError(`Falta responder: ${sinResponder.map((q) => q.label).join(' · ')}`);
      return;
    }
    setError('');
    send();
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/60 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-title"
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-paper p-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-xl transition hover:bg-mist"
        >
          ×
        </button>

        <h2 id="booking-title" className="font-serif text-3xl leading-tight">
          {svc.name}
        </h2>
        <p className="mt-1 text-xs uppercase tracking-widest text-accent">
          {svc.price}
          {bloque && ` · ${service.duration}`}
        </p>
        {withAddon && !sent && (
          <fieldset className="mt-5">
            <legend className="text-xs uppercase tracking-widest text-accent">¿Quieres agregar algo a tu cita?</legend>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                ['ninguna', 'Sin epilación', ''],
                ['henna', 'Epilación con henna', '+10 USD'],
                ['diseno', 'Epilación con diseño', '+6 USD'],
                ['lamination', 'Brows lamination', '+25 USD'],
              ].map(([id, nombre, precio]) => (
                <label
                  key={id}
                  className={`flex min-h-[5.5rem] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-3 py-3 text-center transition ${
                    addon === id ? 'bg-ink text-paper shadow-md' : 'bg-white/70 ring-1 ring-mist hover:bg-mist'
                  }`}
                >
                  <input
                    type="radio"
                    name="addon-pestanas"
                    value={id}
                    checked={addon === id}
                    onChange={() => setAddon(id)}
                    className="sr-only"
                  />
                  <span className="font-serif text-base leading-tight">{nombre}</span>
                  {precio && (
                    <span className={`text-xs uppercase tracking-widest ${addon === id ? 'text-paper/80' : 'text-accent'}`}>
                      {precio}
                    </span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {esEpilacion && !sent && (
          <fieldset className="mt-5">
            <legend className="text-xs uppercase tracking-widest text-accent">¿Qué quieres hacerte?</legend>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[
                ['henna', 'Epilación con henna', '10 USD'],
                ['diseno', 'Epilación con diseño', '6 USD'],
              ].map(([id, nombre, precio]) => (
                <label
                  key={id}
                  className={`flex cursor-pointer flex-col gap-1 rounded-2xl px-4 py-4 transition ${
                    variante === id ? 'bg-ink text-paper shadow-md' : 'bg-white/70 ring-1 ring-mist hover:bg-mist'
                  }`}
                >
                  <input
                    type="radio"
                    name="variante-epilacion"
                    value={id}
                    checked={variante === id}
                    onChange={() => setVariante(id)}
                    className="sr-only"
                  />
                  <span className="font-serif text-lg leading-tight">{nombre}</span>
                  <span
                    className={`text-xs uppercase tracking-widest ${variante === id ? 'text-paper/80' : 'text-accent'}`}
                  >
                    {precio}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {sent && (
          <div className="mt-6 space-y-4 text-sm leading-relaxed">
            <p>
              Para apartar tu horario, toca el botón de WhatsApp y envía el mensaje. El horario queda reservado cuando lo
              envías; si no lo envías, sigue libre.
            </p>
            <button
              type="button"
              onClick={enviarPorWhatsApp}
              disabled={apartando}
              className="btn-fill w-full disabled:opacity-50"
            >
              {apartando ? 'Apartando tu horario…' : 'Enviar mensaje por WhatsApp'}
            </button>
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-xs uppercase leading-relaxed tracking-widest text-red-700">{error}</p>}
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(sent.message)}
              className="w-full text-center text-xs uppercase tracking-widest text-accent underline-offset-4 hover:underline"
            >
              Copiar mensaje
            </button>
          </div>
        )}

        {!sent && step === 1 && (
          <div className="mt-6 space-y-6">
            <label className="block text-sm">
              Nombre del cliente
              <input
                className={`${inputClass} ${marcarFalta('nombre') ? 'border-red-600 ring-1 ring-red-600' : ''}`}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              Teléfono
              <input
                type="tel"
                className={`${inputClass} ${marcarFalta('teléfono') ? 'border-red-600 ring-1 ring-red-600' : ''}`}
                value={form.telefono}
                onChange={update('telefono')}
              />
            </label>
            <label className="block text-sm">
              Usuario de Instagram <span className="text-accent">(opcional)</span>
              <input className={inputClass} value={form.instagram} onChange={update('instagram')} />
            </label>

            <div>
              <p className="text-sm">Fecha</p>
              <div className="mt-2">
                <Calendar
                  value={fecha}
                  onChange={(d) => {
                    setFecha(d);
                    setHora('');
                  }}
                  isDisabled={(d) =>
                    rango === null ||
                    d < todayISO() ||
                    d > maxBookingISO() ||
                    !openDay(d) ||
                    horasDelDia(d, rango).length === 0
                  }
                />
              </div>
              {rango === null && !errorRango && <p className="mt-2 text-sm text-accent">Cargando calendario…</p>}
              {errorRango && (
                <p className="mt-2 text-sm text-accent">
                  No pudimos cargar el calendario.{' '}
                  <button type="button" onClick={reintentarCalendario} className="underline underline-offset-4">
                    Reintentar
                  </button>
                </p>
              )}
              <p className="mt-2 text-xs text-accent">Puedes agendar hasta 3 semanas desde hoy.</p>
              {marcarFalta('fecha') && <p className="mt-2 text-sm font-medium text-red-600">Elige una fecha.</p>}
              {fecha && !openDay(fecha) && (
                <p className="mt-2 text-sm text-accent">Ese día no hay atención para este servicio.</p>
              )}
            </div>

            {fecha && openDay(fecha) && (
              <fieldset>
                <legend className={`text-sm ${marcarFalta(bloque ? 'horario' : 'hora') ? 'text-red-600' : ''}`}>
                  {bloque ? 'Horario del curso' : 'Hora disponible'}
                  {marcarFalta(bloque ? 'horario' : 'hora') && ' · elige una hora'}
                </legend>
                {cargando && <p className="mt-2 text-sm text-accent">Cargando horarios…</p>}
                {errorCarga && <p className="mt-2 text-sm text-accent">No pudimos cargar los horarios. Intenta de nuevo.</p>}
                {!cargando && !errorCarga && availableTimes.length === 0 && (
                  <p className="mt-2 text-sm text-accent">
                    {bloque ? 'Ese día ya está ocupado para el curso.' : 'No hay horarios disponibles para esa fecha.'}
                  </p>
                )}
                {bloque && availableTimes.length > 0 && (
                  <p className="mt-2 text-sm">{fechaTexto()}</p>
                )}
                {!bloque && !cargando && !errorCarga && (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {horasConEstado(fecha, busy).map(({ h, libre }) => (
                      <button
                        key={h}
                        type="button"
                        disabled={!libre}
                        onClick={() => setHora(h)}
                        className={`rounded-xl px-2 py-2 text-sm transition ${
                          !libre
                            ? 'cursor-not-allowed bg-mist/60 text-ink/40 line-through'
                            : hora === h
                              ? 'bg-ink text-paper'
                              : 'bg-mist hover:bg-mist/60'
                        }`}
                      >
                        {formatHour(h)}
                      </button>
                    ))}
                  </div>
                )}
              </fieldset>
            )}

            {error && (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-xs uppercase leading-relaxed tracking-widest text-red-700">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={goToStep2}
              disabled={loading}
              className="btn-fill w-full disabled:opacity-50"
            >
              {preferences ? 'Continuar' : 'Solicitar cita'}
            </button>
          </div>
        )}

        {!sent && step === 2 && (
          <form ref={formRef} onSubmit={submit} noValidate className="mt-6 space-y-6">
            <div className="rounded-xl bg-mist px-4 py-3 text-sm">
              <p className="capitalize">{fechaTexto()}</p>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="mt-1 text-xs uppercase tracking-widest text-accent underline-offset-4 hover:underline"
              >
                Cambiar fecha u hora
              </button>
            </div>

            {preferences &&
              questions.map((q) => (
                <fieldset key={q.key}>
                  <legend className={`text-sm ${intentoPaso2 && !form[q.key] ? 'font-medium text-red-600' : ''}`}>
                    {q.label}
                  </legend>
                  <div className="mt-2 space-y-2">
                    {q.options.map((option) => (
                      <label
                        key={option}
                        className="flex cursor-pointer items-center gap-3 rounded-xl bg-mist px-4 py-3 text-sm transition hover:bg-mist/60"
                      >
                        <input
                          required
                          type="radio"
                          name={q.key}
                          value={option}
                          checked={form[q.key] === option}
                          onChange={update(q.key)}
                          className="accent-ink"
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}

            <label className="block text-sm">
              Escribe cualquier dato que desees, añadir o eliminar tu servicio{' '}
              <span className="text-accent">(opcional)</span>
              <textarea rows={3} className={inputClass} value={form.extra} onChange={update('extra')} />
            </label>

            {error && (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-xs uppercase leading-relaxed tracking-widest text-red-700">
                {error}
              </p>
            )}

            <button type="submit" disabled={loading} className="btn-fill w-full disabled:opacity-50">
              Solicitar cita
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}
