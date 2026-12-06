import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BookingPageChrome, bookingButtonStyle } from '../components/booking/BookingPageChrome';
import { emptyAppearance } from '../lib/booking-appearance';
import {
  createGuestBooking,
  formatBookingTime,
  groupSlots,
  clearSubmissionKey,
  guestBookingError,
  loadOpenSlots,
  loadPublicBookingPage,
  submissionKey,
  type BookingReceipt,
  type BookingSlot,
  type PublicBookingPage,
  type PublicService,
} from '../lib/public-booking';

const fieldClass = 'mt-1 min-h-11 w-full rounded-lg border border-gray-700 bg-[#0A0F1E] px-3 text-white';

export default function Book() {
  const { slug = '' } = useParams();
  const [page, setPage] = useState<PublicBookingPage | null>(null);
  const [missing, setMissing] = useState(false);
  const [service, setService] = useState<PublicService | null>(null);
  const [slots, setSlots] = useState<BookingSlot[]>([]);
  const [slot, setSlot] = useState<BookingSlot | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null);

  useEffect(() => {
    let stopped = false;
    setLoading(true);
    setError('');
    setMissing(false);
    loadPublicBookingPage(slug)
      .then(next => {
        if (stopped) return;
        setPage(next);
        setMissing(!next);
        if (next?.services.length === 1) setService(next.services[0]);
      })
      .catch(reason => { if (!stopped) setError(guestBookingError(reason, 'This booking page could not be loaded.')); })
      .finally(() => { if (!stopped) setLoading(false); });
    return () => { stopped = true; };
  }, [slug]);

  useEffect(() => {
    if (!page || !service) return;
    let stopped = false;
    setSlotsLoading(true);
    setError('');
    loadOpenSlots(page.slug, service.id)
      .then(next => {
        if (stopped) return;
        setSlots(next);
        setSlot(current => {
          if (!current) return null;
          return next.some(item => item.starts_at === current.starts_at) ? current : null;
        });
      })
      .catch(reason => { if (!stopped) setError(guestBookingError(reason, 'Open times could not be loaded.')); })
      .finally(() => { if (!stopped) setSlotsLoading(false); });
    return () => { stopped = true; };
  }, [page, service]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!page || !service || !slot || saving) return;
    setSaving(true);
    setError('');
    const chosen = slot;
    const submissionParts = `${page.slug}:${service.id}:${chosen.starts_at}:${email.trim().toLowerCase()}`;
    const key = submissionKey(submissionParts);
    try {
      const next = await createGuestBooking({
        slug: page.slug,
        serviceId: service.id,
        startsAt: chosen.starts_at,
        guestName: name,
        guestEmail: email,
        guestPhone: phone,
        idempotencyKey: key,
      });
      setReceipt(next);
    } catch (reason) {
      const raw = reason && typeof reason === 'object' && 'message' in reason ? String(reason.message) : '';
      if (raw.includes('booking was cancelled') || raw.includes('appointment conflict') || raw.includes('slot is not open')) {
        clearSubmissionKey(submissionParts);
      }
      setError(guestBookingError(reason, 'The appointment could not be booked.'));
      setSlotsLoading(true);
      loadOpenSlots(page.slug, service.id)
        .then(next => {
          setSlots(next);
          setSlot(current => {
            if (!current) return null;
            return next.some(item => item.starts_at === current.starts_at) ? current : null;
          });
        })
        .catch(() => undefined)
        .finally(() => setSlotsLoading(false));
    } finally {
      setSaving(false);
    }
  }

  const appearance = useMemo(() => emptyAppearance({
    logo_path: page?.logo_path ?? null,
    heading: page?.heading ?? page?.business_name ?? null,
    welcome_message: page?.welcome_message ?? page?.booking_intro ?? null,
    accent_color: page?.brand_accent ?? page?.brand_primary ?? '#2283B8',
    theme: page?.theme === 'light' ? 'light' : 'dark',
    button_label: page?.button_label ?? 'Book appointment',
  }), [page]);

  const groups = page ? groupSlots(slots, page.timezone) : [];
  const lightFields = appearance.theme === 'light';
  const detailFieldClass = lightFields
    ? 'mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-[#0A0F1E]'
    : fieldClass;

  return (
    <div className={`min-h-screen px-4 py-10 ${appearance.theme === 'light' ? 'bg-[#f4f7fb] text-[#0A0F1E]' : 'bg-[#0A0F1E] text-white'}`}>
      <main className="mx-auto max-w-2xl">
        {loading && <div className="h-64 animate-pulse rounded-xl bg-[#0d1424]/40" />}
        {error && (
          <p role="alert" className={`mb-4 ${appearance.theme === 'light' ? 'text-red-700' : 'text-red-200'}`}>
            {error}
          </p>
        )}
        {!loading && missing && <h1 className="text-3xl font-bold">This booking page is not available.</h1>}
        {!loading && page && (
          <BookingPageChrome
            appearance={appearance}
            businessName={page.business_name}
            intro={page.booking_intro}
            timezone={page.timezone}
            location={page.location}
            phone={page.phone}
            email={page.email}
            policies={page.policies}
            services={page.services}
            interactive
            selectedServiceId={service?.id ?? null}
            onSelectService={id => {
              const next = page.services.find(item => item.id === id) ?? null;
              setService(next);
              setSlot(null);
            }}
          >
            {receipt ? (
              <section className="mt-8" aria-live="polite">
                <h2 className="text-xl font-semibold">Appointment booked</h2>
                <p className="mt-2 opacity-90">
                  {receipt.service_name} with {receipt.business_name} on {formatBookingTime(receipt.starts_at, receipt.timezone, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.
                </p>
                <p className="mt-3 text-sm opacity-70">
                  {receipt.confirmation_queued
                    ? 'A confirmation email is queued for the address you entered. Keep this page until it arrives.'
                    : 'Save this confirmation. This page does not send an email.'}
                </p>
              </section>
            ) : (
              <>
                {service && (
                  <section className="mt-8">
                    <h2 className="text-lg font-semibold">Open times</h2>
                    {slotsLoading && <div className="mt-3 h-24 animate-pulse rounded-lg bg-black/10" />}
                    {!slotsLoading && groups.length === 0 && <p className="mt-2 opacity-80">No open times in the next two weeks.</p>}
                    <div className="mt-3 space-y-4">
                      {groups.map(([label, times]) => (
                        <section key={label}>
                          <h3 className="text-sm font-semibold opacity-80">{label}</h3>
                          <ul className="mt-2 flex flex-wrap gap-2">
                            {times.map(time => (
                              <li key={time.starts_at}>
                                <button
                                  type="button"
                                  aria-pressed={slot?.starts_at === time.starts_at}
                                  onClick={() => setSlot(time)}
                                  className="min-h-11 rounded-lg border px-3"
                                  style={slot?.starts_at === time.starts_at ? bookingButtonStyle(appearance.accent_color) : undefined}
                                >
                                  {formatBookingTime(time.starts_at, page.timezone, { hour: 'numeric', minute: '2-digit' })}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))}
                    </div>
                  </section>
                )}
                {service && slot && (
                  <form className="mt-8 space-y-4" onSubmit={onSubmit}>
                    <h2 className="text-lg font-semibold">Your details</h2>
                    <label className="block text-sm opacity-80">Name
                      <input required maxLength={200} autoComplete="name" value={name} onChange={event => setName(event.target.value)} className={detailFieldClass} />
                    </label>
                    <label className="block text-sm opacity-80">Email
                      <input required type="email" maxLength={320} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={detailFieldClass} />
                    </label>
                    <label className="block text-sm opacity-80">Phone
                      <input required maxLength={40} autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} className={detailFieldClass} />
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-11 rounded-lg px-4 font-semibold disabled:opacity-50"
                      style={bookingButtonStyle(appearance.accent_color)}
                    >
                      {saving ? 'Booking…' : (appearance.button_label || 'Book appointment')}
                    </button>
                  </form>
                )}
              </>
            )}
          </BookingPageChrome>
        )}
      </main>
    </div>
  );
}
