import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { BookingPageChrome } from '../../components/booking/BookingPageChrome';
import {
  appearanceError,
  emptyAppearance,
  getBookingAppearance,
  publishBookingAppearance,
  resetBookingAppearance,
  saveBookingAppearanceDraft,
  type BookingAppearance,
  type BookingAppearanceState,
} from '../../lib/booking-appearance';
import type { CrmSelection } from '../../lib/crm';
import {
  bookingError,
  formatClock,
  formatDuration,
  getBookingSettings,
  listServices,
  listWeeklyHours,
  weekdayLabel,
  type BookingService,
  type BookingSettings,
  type WeeklyWindow,
} from '../../lib/crm-booking';
import { getBookingPublication, setBookingPublished } from '../../lib/public-booking';

const fieldClass = 'mt-1 min-h-11 w-full rounded-lg border border-gray-700 bg-[#0A0F1E] px-3 text-white';

export default function BookingPreview() {
  const workspace = useOutletContext<CrmSelection>();
  const [settings, setSettings] = useState<BookingSettings | null>(null);
  const [services, setServices] = useState<BookingService[]>([]);
  const [windows, setWindows] = useState<WeeklyWindow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [published, setPublished] = useState<boolean | null>(null);
  const [publishError, setPublishError] = useState('');
  const [publishSaving, setPublishSaving] = useState(false);

  const [appearanceState, setAppearanceState] = useState<BookingAppearanceState | null>(null);
  const [draft, setDraft] = useState<BookingAppearance>(emptyAppearance());
  const [appearanceErrorText, setAppearanceErrorText] = useState('');
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [appearanceNotice, setAppearanceNotice] = useState('');

  useEffect(() => {
    let stopped = false;
    setLoading(true);
    setError('');
    setAppearanceErrorText('');
    Promise.all([
      getBookingSettings(workspace.organizationId),
      listServices(workspace.organizationId),
      listWeeklyHours(workspace.organizationId),
    ]).then(([nextSettings, nextServices, schedule]) => {
      if (stopped) return;
      setSettings(nextSettings);
      setServices(nextServices.filter(service => service.active));
      setWindows(schedule.windows);
      if (!nextSettings) setError('Booking settings are not available for this workspace.');
    }).catch(reason => {
      if (!stopped) setError(bookingError(reason, 'The booking page could not be loaded.'));
    }).finally(() => { if (!stopped) setLoading(false); });

    getBookingAppearance(workspace.organizationId)
      .then(appearance => {
        if (stopped) return;
        setAppearanceState(appearance);
        setDraft(appearance.draft);
      })
      .catch(reason => {
        if (!stopped) setAppearanceErrorText(appearanceError(reason, 'Booking appearance could not be loaded.'));
      });

    return () => { stopped = true; };
  }, [workspace.organizationId]);

  useEffect(() => {
    let stopped = false;
    getBookingPublication(workspace.organizationId)
      .then(value => { if (!stopped) setPublished(value); })
      .catch(reason => { if (!stopped) setPublishError(bookingError(reason, 'Publishing could not be loaded.')); });
    return () => { stopped = true; };
  }, [workspace.organizationId]);

  async function onPublish() {
    if (published == null) return;
    setPublishSaving(true);
    setPublishError('');
    try {
      setPublished(await setBookingPublished(workspace.organizationId, !published));
    } catch (reason) {
      setPublishError(bookingError(reason, 'The booking page could not be updated.'));
    } finally {
      setPublishSaving(false);
    }
  }

  async function onSaveDraft() {
    setAppearanceBusy(true);
    setAppearanceErrorText('');
    setAppearanceNotice('');
    try {
      const saved = await saveBookingAppearanceDraft(workspace.organizationId, draft);
      setDraft(saved.draft);
      setAppearanceState(current => ({
        draft: saved.draft,
        published: saved.published,
        defaults: current?.defaults ?? saved.draft,
        updated_at: saved.updated_at,
        logos: current?.logos ?? [],
      }));
      setAppearanceNotice('Draft saved. The public booking page is unchanged until you publish.');
    } catch (reason) {
      setAppearanceErrorText(appearanceError(reason, 'Appearance draft could not be saved.'));
    } finally {
      setAppearanceBusy(false);
    }
  }

  async function onPublishAppearance() {
    setAppearanceBusy(true);
    setAppearanceErrorText('');
    setAppearanceNotice('');
    try {
      await saveBookingAppearanceDraft(workspace.organizationId, draft);
      const publishedAppearance = await publishBookingAppearance(workspace.organizationId);
      setDraft(publishedAppearance.draft);
      setAppearanceState(current => current ? {
        ...current,
        draft: publishedAppearance.draft,
        published: publishedAppearance.published,
        updated_at: publishedAppearance.updated_at,
      } : current);
      setAppearanceNotice('Appearance published. Guests see this design on the public booking URL.');
    } catch (reason) {
      setAppearanceErrorText(appearanceError(reason, 'Appearance could not be published.'));
    } finally {
      setAppearanceBusy(false);
    }
  }

  async function onResetAppearance() {
    setAppearanceBusy(true);
    setAppearanceErrorText('');
    setAppearanceNotice('');
    try {
      const reset = await resetBookingAppearance(workspace.organizationId);
      setAppearanceState(reset);
      setDraft(reset.draft);
      setAppearanceNotice('Draft restored to inherited branding. Publish to update the public page.');
    } catch (reason) {
      setAppearanceErrorText(appearanceError(reason, 'Appearance could not be reset.'));
    } finally {
      setAppearanceBusy(false);
    }
  }

  const openDays = [...windows].sort((left, right) => left.weekday - right.weekday);
  const ready = services.length > 0 && openDays.length > 0;
  const publicUrl = `${window.location.origin}/book/${workspace.slug}`;
  const previewServices = useMemo(
    () => services.map(service => ({
      id: service.id,
      name: service.name,
      description: service.description,
      duration_minutes: service.duration_minutes,
    })),
    [services],
  );

  return (
    <section className="max-w-5xl">
      <h1 className="text-3xl font-bold">Booking page</h1>
      <p className="mt-2 text-gray-300">Style the customer-facing booking page, save a draft, then publish without changing the public URL.</p>
      {publishError && <p role="alert" className="mt-4 text-red-200">{publishError}</p>}
      {!loading && published != null && (
        <section className="mt-6 rounded-xl border border-gray-800 bg-[#0d1424] p-5">
          <h2 className="text-lg font-semibold">{published ? 'Booking page is on' : 'Booking page is off'}</h2>
          <p className="mt-2 text-gray-300">
            {ready ? 'Guests can book only while this page is on.' : 'Add at least one service and weekly hours before turning the page on.'}
          </p>
          {published && <p className="mt-3 break-all text-sm text-[#7dd3f5]">{publicUrl}</p>}
          <button
            type="button"
            disabled={publishSaving || (!published && !ready)}
            onClick={() => { void onPublish(); }}
            className="mt-4 min-h-11 rounded-lg bg-[#2283B8] px-4 font-semibold disabled:opacity-50"
          >
            {publishSaving ? 'Saving…' : published ? 'Turn booking page off' : 'Turn booking page on'}
          </button>
        </section>
      )}

      {!loading && settings && (
        <section className="mt-8 rounded-xl border border-gray-800 bg-[#0d1424] p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Appearance</h2>
              <p className="mt-2 text-sm text-gray-300">Defaults come from workspace branding. Drafts stay private until you publish.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={appearanceBusy} onClick={() => { void onSaveDraft(); }} className="min-h-11 rounded-lg border border-gray-600 px-4 font-semibold disabled:opacity-50">Save draft</button>
              <button type="button" disabled={appearanceBusy} onClick={() => { void onPublishAppearance(); }} className="min-h-11 rounded-lg bg-[#2283B8] px-4 font-semibold disabled:opacity-50">Publish appearance</button>
              <button type="button" disabled={appearanceBusy} onClick={() => { void onResetAppearance(); }} className="min-h-11 rounded-lg border border-gray-600 px-4 font-semibold disabled:opacity-50">Reset to inherited</button>
            </div>
          </div>
          {appearanceErrorText && <p role="alert" className="mt-4 text-red-200">{appearanceErrorText}</p>}
          {appearanceNotice && <p role="status" className="mt-4 text-[#7dd3f5]">{appearanceNotice}</p>}
          {appearanceState?.published && (
            <p className="mt-3 text-sm text-gray-400">Published design is live on the public URL. Saving a draft does not change what guests see.</p>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <label className="block text-sm text-gray-300">Page heading
                <input className={fieldClass} maxLength={200} value={draft.heading ?? ''} onChange={event => setDraft(current => ({ ...current, heading: event.target.value }))} />
              </label>
              <label className="block text-sm text-gray-300">Welcome message
                <textarea className={`${fieldClass} min-h-28 py-2`} maxLength={2000} value={draft.welcome_message ?? ''} onChange={event => setDraft(current => ({ ...current, welcome_message: event.target.value }))} />
              </label>
              <label className="block text-sm text-gray-300">Accent color
                <div className="mt-1 flex gap-2">
                  <input
                    type="color"
                    aria-label="Accent color picker"
                    className="h-11 w-14 cursor-pointer rounded border border-gray-700 bg-transparent"
                    value={draft.accent_color && /^#[0-9A-Fa-f]{6}$/.test(draft.accent_color) ? draft.accent_color : '#2283B8'}
                    onChange={event => setDraft(current => ({ ...current, accent_color: event.target.value.toUpperCase() }))}
                  />
                  <input
                    className={fieldClass}
                    maxLength={7}
                    value={draft.accent_color ?? ''}
                    onChange={event => setDraft(current => ({ ...current, accent_color: event.target.value }))}
                    placeholder="#2283B8"
                  />
                </div>
              </label>
              <fieldset>
                <legend className="text-sm text-gray-300">Theme</legend>
                <div className="mt-2 flex gap-3">
                  {(['dark', 'light'] as const).map(theme => (
                    <label key={theme} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 px-3">
                      <input
                        type="radio"
                        name="booking-theme"
                        checked={draft.theme === theme}
                        onChange={() => setDraft(current => ({ ...current, theme }))}
                      />
                      <span className="capitalize">{theme}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="block text-sm text-gray-300">Booking button label
                <input className={fieldClass} maxLength={80} value={draft.button_label ?? ''} onChange={event => setDraft(current => ({ ...current, button_label: event.target.value }))} />
              </label>
              <label className="block text-sm text-gray-300">Logo URL or asset path
                <input
                  className={fieldClass}
                  maxLength={500}
                  value={draft.logo_path ?? ''}
                  onChange={event => setDraft(current => ({ ...current, logo_path: event.target.value }))}
                  placeholder="https://… or /assets/…"
                />
              </label>
              {appearanceState && appearanceState.logos.length > 0 && (
                <div>
                  <p className="text-sm text-gray-300">Workspace logos</p>
                  <ul className="mt-2 space-y-2">
                    {appearanceState.logos.map(logo => (
                      <li key={logo.id}>
                        <button
                          type="button"
                          className="min-h-11 w-full rounded-lg border border-gray-700 px-3 text-left text-sm hover:border-[#2283B8]"
                          onClick={() => {
                            const path = logo.storage_path.startsWith('assets/') ? `/${logo.storage_path}` : logo.storage_path;
                            if (!/^(https:\/\/|\/)/i.test(path)) {
                              setAppearanceErrorText('That workspace logo path cannot be used until it has a public URL.');
                              return;
                            }
                            setDraft(current => ({ ...current, logo_path: path }));
                          }}
                        >
                          {logo.alt_text || logo.storage_path}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div>
              <div className="mb-3 flex gap-2">
                <button type="button" className={`min-h-10 rounded-lg px-3 text-sm font-semibold ${previewViewport === 'desktop' ? 'bg-[#2283B8]' : 'border border-gray-700'}`} onClick={() => setPreviewViewport('desktop')}>Desktop preview</button>
                <button type="button" className={`min-h-10 rounded-lg px-3 text-sm font-semibold ${previewViewport === 'mobile' ? 'bg-[#2283B8]' : 'border border-gray-700'}`} onClick={() => setPreviewViewport('mobile')}>Mobile preview</button>
              </div>
              <div className={`overflow-auto rounded-xl border border-gray-800 p-3 ${previewViewport === 'mobile' ? 'max-w-sm' : ''}`}>
                <BookingPageChrome
                  appearance={draft}
                  businessName={settings.business_name}
                  intro={settings.booking_intro}
                  timezone={settings.timezone}
                  location={settings.location}
                  phone={settings.phone}
                  email={settings.email}
                  policies={settings.policies}
                  services={previewServices}
                  interactive={false}
                  selectedServiceId={previewServices[0]?.id ?? null}
                  viewport={previewViewport}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {loading && <div className="mt-6 h-64 animate-pulse rounded-xl bg-[#0d1424]" />}
      {error && <p role="alert" className="mt-6 text-red-200">{error}</p>}
      {!loading && !error && settings && (
        <article className="mt-8 rounded-xl border border-gray-800 bg-[#0d1424] p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Workspace schedule snapshot</h2>
          <p className="mt-2 text-sm text-gray-300">Services and hours used by the live booking flow.</p>
          <h3 className="mt-6 text-base font-semibold">Services</h3>
          {services.length === 0 ? <p className="mt-2 text-gray-300">No services have been published.</p> : (
            <ul className="mt-3 space-y-3">
              {services.map(service => (
                <li key={service.id} className="rounded-lg border border-gray-800 px-4 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">{service.name}</p>
                    <p className="text-sm text-gray-400">{formatDuration(service.duration_minutes)}</p>
                  </div>
                  {service.description && <p className="mt-1 whitespace-pre-wrap text-sm text-gray-300">{service.description}</p>}
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-6 text-base font-semibold">Weekly hours</h3>
          {openDays.length === 0 ? <p className="mt-2 text-gray-300">No weekly hours have been published.</p> : (
            <ul className="mt-3 space-y-2 text-sm">
              {openDays.map(window => (
                <li key={window.weekday} className="flex justify-between gap-4 rounded-lg border border-gray-800 px-4 py-2">
                  <span>{weekdayLabel(window.weekday)}</span>
                  <span>{formatClock(window.start_minute)} – {formatClock(window.end_minute)}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      )}
    </section>
  );
}
