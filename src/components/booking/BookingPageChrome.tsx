import type { ReactNode } from 'react';
import { contrastText, paintColor, type BookingAppearance, type BookingTheme } from '../../lib/booking-appearance';

export type BookingChromeService = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
};

type Props = {
  appearance: BookingAppearance;
  businessName?: string | null;
  intro?: string | null;
  timezone?: string | null;
  location?: string | null;
  phone?: string | null;
  email?: string | null;
  policies?: string | null;
  services?: BookingChromeService[];
  interactive?: boolean;
  selectedServiceId?: string | null;
  onSelectService?: (serviceId: string) => void;
  children?: ReactNode;
  viewport?: 'desktop' | 'mobile';
  className?: string;
};

function themeShell(theme: BookingTheme) {
  if (theme === 'light') {
    return {
      page: 'bg-[#f4f7fb] text-[#0A0F1E]',
      card: 'bg-white',
      muted: 'text-slate-600',
      soft: 'text-slate-500',
      borderFallback: '#dbe3ee',
      serviceIdle: 'border-slate-200',
      serviceActive: 'border-current',
    };
  }
  return {
    page: 'bg-[#0A0F1E] text-white',
    card: 'bg-[#0d1424]',
    muted: 'text-gray-200',
    soft: 'text-gray-400',
    borderFallback: '#1f2937',
    serviceIdle: 'border-gray-700',
    serviceActive: 'border-current',
  };
}

export function BookingPageChrome({
  appearance,
  businessName,
  intro,
  timezone,
  location,
  phone,
  email,
  policies,
  services = [],
  interactive = true,
  selectedServiceId = null,
  onSelectService,
  children,
  viewport = 'desktop',
  className = '',
}: Props) {
  const theme = appearance.theme === 'light' ? 'light' : 'dark';
  const shell = themeShell(theme);
  const accent = paintColor(appearance.accent_color) ?? '#2283B8';
  const heading = appearance.heading?.trim() || businessName?.trim() || 'Book an appointment';
  const welcome = appearance.welcome_message ?? intro;
  const buttonLabel = appearance.button_label?.trim() || 'Book appointment';
  const buttonText = contrastText(accent);
  const headingColor = theme === 'light'
    ? (contrastText(accent) === '#0A0F1E' ? accent : '#0A0F1E')
    : (contrastText(accent) === '#ffffff' ? accent : '#ffffff');
  const widthClass = viewport === 'mobile' ? 'max-w-[24rem]' : 'max-w-2xl';
  const timezoneLabel = timezone
    ? new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'short' })
      .formatToParts(new Date())
      .find(part => part.type === 'timeZoneName')?.value || timezone
    : null;

  return (
    <div className={`${shell.page} ${widthClass} ${className}`}>
      <article
        className={`rounded-xl border p-5 sm:p-6 ${shell.card}`}
        style={{ borderColor: paintColor(appearance.accent_color) ?? shell.borderFallback }}
      >
        {appearance.logo_path && (
          <img
            src={appearance.logo_path}
            alt=""
            className="mb-4 h-12 w-auto max-w-[12rem] object-contain"
          />
        )}
        <h1 className="text-3xl font-bold" style={{ color: headingColor }}>{heading}</h1>
        {welcome && <p className={`mt-3 whitespace-pre-wrap ${shell.muted}`}>{welcome}</p>}
        {(location || phone || email || timezone) && (
          <dl className={`mt-4 space-y-1 text-sm ${shell.soft}`}>
            {location && <div>{location}</div>}
            {phone && <div>{phone}</div>}
            {email && <div>{email}</div>}
            {timezoneLabel && <div>{timezoneLabel}</div>}
          </dl>
        )}

        <h2 className="mt-8 text-lg font-semibold">Services</h2>
        {services.length === 0 ? (
          <p className={`mt-2 ${shell.muted}`}>No services have been published.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {services.map(service => {
              const selected = selectedServiceId === service.id;
              const classNameButton = `min-h-11 w-full rounded-lg border px-4 py-3 text-left ${selected ? shell.serviceActive : shell.serviceIdle}`;
              if (!interactive) {
                return (
                  <li key={service.id} className={`${classNameButton} ${selected ? (theme === 'light' ? 'bg-black/5' : 'bg-white/10') : ''}`} style={selected ? { borderColor: accent } : undefined}>
                    <span className="font-medium">{service.name}</span>
                    <span className={`mt-1 block text-sm ${shell.soft}`}>{service.duration_minutes} minutes</span>
                    {service.description && <span className={`mt-1 block text-sm ${shell.muted}`}>{service.description}</span>}
                  </li>
                );
              }
              return (
                <li key={service.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectService?.(service.id)}
                    className={classNameButton}
                    style={selected ? { borderColor: accent, backgroundColor: `${accent}33` } : undefined}
                  >
                    <span className="font-medium">{service.name}</span>
                    <span className={`mt-1 block text-sm ${shell.soft}`}>{service.duration_minutes} minutes</span>
                    {service.description && <span className={`mt-1 block text-sm ${shell.muted}`}>{service.description}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {children}

        {!interactive && (
          <div className="mt-8">
            <button
              type="button"
              disabled
              className="min-h-11 rounded-lg px-4 font-semibold opacity-80"
              style={{ backgroundColor: accent, color: buttonText }}
            >
              {buttonLabel}
            </button>
            <p className={`mt-2 text-sm ${shell.soft}`}>Preview only — bookings stay on the public page.</p>
          </div>
        )}

        {policies && (
          <>
            <h2 className="mt-8 text-lg font-semibold">Policies</h2>
            <p className={`mt-2 whitespace-pre-wrap ${shell.muted}`}>{policies}</p>
          </>
        )}
      </article>
    </div>
  );
}

export function bookingButtonStyle(accent: string | null | undefined) {
  const background = paintColor(accent) ?? '#2283B8';
  return { backgroundColor: background, color: contrastText(background) };
}
