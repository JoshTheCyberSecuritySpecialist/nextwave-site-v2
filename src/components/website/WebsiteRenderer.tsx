import { CSSProperties, FormEvent, Fragment, ReactNode, useState } from 'react';
import { fontStack, readableOn, unfinishedLabel } from '../../lib/website-sections.mjs';

type Section = {
  id: string;
  type: string;
  title?: string;
  body?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
  items?: Array<{ key?: string; name: string; description?: string; imageUrl?: string }>;
  hidden?: boolean;
};

type Page = {
  type: string;
  slug: string;
  title: string;
  description?: string;
  sections: Section[];
};

export type WebsiteContent = {
  schemaVersion?: number;
  pages?: Page[];
  theme?: { primary?: string; secondary?: string; font?: string; logoUrl?: string };
  navigation?: Array<{ label: string; href: string }>;
  meta?: { title?: string; description?: string };
  unfinished?: string[];
};

export type WebsiteInquiryInput = {
  name: string;
  email: string;
  phone: string;
  body: string;
};

function isInternalPageHref(href: string) {
  return href === '/' || /^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(href);
}

function CtaLink({
  href,
  label,
  primary,
  onNavigate,
  bookingPath,
}: {
  href: string;
  label: string;
  primary: string;
  onNavigate?: (slug: string) => void;
  bookingPath?: string | null;
}) {
  const className = 'mt-6 inline-flex min-h-11 items-center rounded-lg px-5 font-semibold';
  const resolved = href.startsWith('/book/')
    ? (bookingPath || '/contact')
    : (href || '/contact');
  const style = { backgroundColor: primary, color: readableOn(primary) };
  if (resolved.startsWith('/book/')) {
    return <a href={resolved} className={className} style={style}>{label}</a>;
  }
  if (isInternalPageHref(resolved) && onNavigate) {
    const slug = resolved === '/' ? 'home' : resolved.replace(/^\//, '');
    return (
      <button type="button" className={className} style={style} onClick={() => onNavigate(slug)}>
        {label}
      </button>
    );
  }
  return <a href={resolved} className={className} style={style}>{label}</a>;
}

function ContactFormSection({
  section,
  primary,
  onSubmitInquiry,
}: {
  section: Section;
  primary: string;
  onSubmitInquiry?: (input: WebsiteInquiryInput) => Promise<void>;
}) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onSubmitInquiry) {
      setError('Contact form is unavailable in this preview.');
      setStatus('failed');
      return;
    }
    const form = new FormData(event.currentTarget);
    setStatus('sending');
    setError('');
    try {
      await onSubmitInquiry({
        name: String(form.get('name') ?? ''),
        email: String(form.get('email') ?? ''),
        phone: String(form.get('phone') ?? ''),
        body: String(form.get('body') ?? ''),
      });
      setStatus('sent');
      event.currentTarget.reset();
    } catch (reason) {
      setStatus('failed');
      setError(reason instanceof Error && reason.message ? reason.message : 'Message could not be sent.');
    }
  }

  return (
    <section className="px-6 py-12 sm:px-10" id={section.id} data-section-type="contact_form">
      {section.title && <h2 className="text-3xl font-bold text-white">{section.title}</h2>}
      {section.body && <p className="mt-3 max-w-2xl text-slate-300">{section.body}</p>}
      <form className="mt-6 max-w-xl space-y-3" onSubmit={onSubmit}>
        <label className="block text-sm text-slate-300">Name<input name="name" required maxLength={120} className="mt-1 min-h-11 w-full rounded-lg border border-white/15 bg-black/20 px-3" /></label>
        <label className="block text-sm text-slate-300">Email<input name="email" type="email" required maxLength={254} className="mt-1 min-h-11 w-full rounded-lg border border-white/15 bg-black/20 px-3" /></label>
        <label className="block text-sm text-slate-300">Phone<input name="phone" maxLength={40} className="mt-1 min-h-11 w-full rounded-lg border border-white/15 bg-black/20 px-3" /></label>
        <label className="block text-sm text-slate-300">Message<textarea name="body" required maxLength={4000} rows={5} className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2" /></label>
        {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
        {status === 'sent' && <p role="status" className="text-sm text-emerald-200">Message sent. The business will follow up.</p>}
        <button type="submit" disabled={status === 'sending' || !onSubmitInquiry} className="min-h-11 rounded-lg px-5 font-semibold disabled:opacity-50" style={{ backgroundColor: primary, color: readableOn(primary) }}>
          {status === 'sending' ? 'Sending…' : 'Send message'}
        </button>
      </form>
    </section>
  );
}

function HeadingBlock({
  section,
  primary,
  onNavigate,
  bookingPath,
  className,
  style,
}: {
  section: Section;
  primary: string;
  onNavigate?: (slug: string) => void;
  bookingPath?: string | null;
  className: string;
  style?: CSSProperties;
}) {
  return (
    <section className={className} id={section.id} data-section-type={section.type} style={style}>
      <div className={section.imageUrl ? 'grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center' : undefined}>
        <div>
          {section.title && <h2 className="text-3xl font-bold text-white">{section.title}</h2>}
          {section.body && <p className="mt-3 max-w-2xl whitespace-pre-wrap text-slate-300">{section.body}</p>}
          {section.ctaLabel && (
            <CtaLink href={section.ctaHref || '/contact'} label={section.ctaLabel} primary={primary} onNavigate={onNavigate} bookingPath={bookingPath} />
          )}
        </div>
        {section.imageUrl && (
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/20">
            <img src={section.imageUrl} alt="" className="aspect-[4/3] w-full object-cover object-center" />
          </div>
        )}
      </div>
    </section>
  );
}

function GallerySection({ section }: { section: Section }) {
  const items = section.items ?? [];
  return (
    <section className="px-6 py-12 sm:px-10" id={section.id} data-section-type="gallery">
      {section.title && <h2 className="text-3xl font-bold text-white">{section.title}</h2>}
      {section.body && <p className="mt-3 max-w-2xl text-slate-300">{section.body}</p>}
      {items.length === 0 ? (
        <p className="mt-6 text-sm text-slate-400">No portfolio photos yet.</p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(item => (
            <li key={item.key || item.name} className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
              <div className="aspect-square bg-black/30">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover object-center" />
                ) : (
                  <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-400">
                    Add a photo
                  </div>
                )}
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-white">{item.name}</h3>
                {item.description && <p className="mt-1 text-sm text-slate-300">{item.description}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SectionView({
  section,
  primary,
  onNavigate,
  onSubmitInquiry,
  bookingPath,
}: {
  section: Section;
  primary: string;
  onNavigate?: (slug: string) => void;
  onSubmitInquiry?: (input: WebsiteInquiryInput) => Promise<void>;
  bookingPath?: string | null;
}) {
  if (section.hidden) return null;
  if (section.type === 'contact_form') {
    return <ContactFormSection section={section} primary={primary} onSubmitInquiry={onSubmitInquiry} />;
  }
  if (section.type === 'gallery') {
    return <GallerySection section={section} />;
  }
  if (section.type === 'hero') {
    return (
      <section
        className="relative overflow-hidden px-6 py-16 sm:px-10"
        id={section.id}
        data-section-type="hero"
        style={section.imageUrl
          ? { backgroundImage: `linear-gradient(160deg, rgba(0,0,0,0.72), rgba(0,0,0,0.45)), url(${section.imageUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
          : { background: `linear-gradient(160deg, ${primary}22, transparent 70%)` }}
      >
        <p className="text-sm font-semibold uppercase tracking-[0.2em]" style={{ color: primary }}>Welcome</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-6xl">{section.title}</h1>
        {section.body && <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-200">{section.body}</p>}
        {section.ctaLabel && (
          <div className="mt-2">
            <CtaLink href={section.ctaHref || '/contact'} label={section.ctaLabel} primary={primary} onNavigate={onNavigate} bookingPath={bookingPath} />
          </div>
        )}
      </section>
    );
  }
  if (section.type === 'services_list') {
    return (
      <section className="px-6 py-12 sm:px-10" id={section.id} data-section-type="services_list">
        {section.title && <h2 className="text-3xl font-bold text-white">{section.title}</h2>}
        {section.body && <p className="mt-3 max-w-2xl text-slate-300">{section.body}</p>}
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {(section.items ?? []).map(item => (
            <li key={item.key || item.name} className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <h3 className="text-xl font-semibold text-white">{item.name}</h3>
              {item.description && <p className="mt-2 text-sm leading-6 text-slate-300">{item.description}</p>}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  if (section.type === 'faq') {
    return (
      <section className="px-6 py-12 sm:px-10" id={section.id} data-section-type="faq">
        {section.title && <h2 className="text-3xl font-bold text-white">{section.title}</h2>}
        {section.body && <p className="mt-3 max-w-2xl text-slate-300">{section.body}</p>}
        <div className="mt-6 max-w-3xl space-y-3">
          {(section.items ?? []).map(item => (
            <details key={item.key || item.name} className="rounded-xl border border-white/10 bg-white/5">
              <summary className="cursor-pointer px-4 py-3 font-semibold text-white">{item.name}</summary>
              {item.description && <p className="px-4 pb-4 text-sm leading-6 text-slate-300">{item.description}</p>}
            </details>
          ))}
        </div>
      </section>
    );
  }
  if (section.type === 'steps') {
    return (
      <section className="px-6 py-12 sm:px-10" id={section.id} data-section-type="steps">
        {section.title && <h2 className="text-3xl font-bold text-white">{section.title}</h2>}
        {section.body && <p className="mt-3 max-w-2xl text-slate-300">{section.body}</p>}
        <ol className="mt-8 space-y-5">
          {(section.items ?? []).map((item, index) => (
            <li key={item.key || item.name} className="flex gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold" style={{ backgroundColor: primary, color: readableOn(primary) }}>{index + 1}</span>
              <div>
                <h3 className="text-xl font-semibold text-white">{item.name}</h3>
                {item.description && <p className="mt-1 text-sm leading-6 text-slate-300">{item.description}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>
    );
  }
  if (section.type === 'hours') {
    return (
      <section className="px-6 py-12 sm:px-10" id={section.id} data-section-type="hours">
        {section.title && <h2 className="text-3xl font-bold text-white">{section.title}</h2>}
        {section.body && <p className="mt-3 max-w-2xl text-slate-300">{section.body}</p>}
        <dl className="mt-6 max-w-xl">
          {(section.items ?? []).map(item => (
            <div key={item.key || item.name} className="flex items-baseline justify-between gap-4 border-b border-white/10 py-3">
              <dt className="font-semibold text-white">{item.name}</dt>
              <dd className="text-sm text-slate-300">{item.description}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }
  if (section.type === 'about') {
    return <HeadingBlock section={section} primary={primary} onNavigate={onNavigate} bookingPath={bookingPath} className="border-l-4 px-6 py-12 sm:px-10" style={{ borderColor: primary }} />;
  }
  if (section.type === 'contact_cta') {
    return <HeadingBlock section={section} primary={primary} onNavigate={onNavigate} bookingPath={bookingPath} className="mx-6 my-10 rounded-2xl border border-white/10 bg-white/5 px-6 py-10 sm:mx-10" />;
  }
  if (section.type === 'text') {
    return <HeadingBlock section={section} primary={primary} onNavigate={onNavigate} bookingPath={bookingPath} className="px-6 py-12 sm:px-10" />;
  }
  return <HeadingBlock section={section} primary={primary} onNavigate={onNavigate} bookingPath={bookingPath} className="px-6 py-12 sm:px-10" />;
}

export function WebsiteRenderer({
  content,
  activeSlug = 'home',
  onNavigate,
  onSubmitInquiry,
  bookingPath = null,
  viewport = 'desktop',
  betweenSections,
  frameSection,
}: {
  content: WebsiteContent | null | undefined;
  activeSlug?: string;
  onNavigate?: (slug: string) => void;
  onSubmitInquiry?: (input: WebsiteInquiryInput) => Promise<void>;
  bookingPath?: string | null;
  viewport?: 'desktop' | 'mobile';
  betweenSections?: (index: number) => ReactNode;
  frameSection?: (section: Section, index: number, node: ReactNode) => ReactNode;
}) {
  if (!content?.pages?.length) {
    return <p className="rounded-xl border border-gray-800 bg-[#0d1424] p-6 text-gray-300">No draft content yet.</p>;
  }
  const primary = content.theme?.primary || '#2283B8';
  const secondary = content.theme?.secondary || '#0A0F1E';
  const page = content.pages.find(item => item.slug === activeSlug) ?? content.pages[0];
  const widthClass = viewport === 'mobile' ? 'mx-auto max-w-sm' : 'w-full';

  return (
    <div className={widthClass}>
      {(content.unfinished?.length ?? 0) > 0 && (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <p className="font-semibold">Unfinished before publish</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {content.unfinished?.map(item => <li key={item}>{unfinishedLabel(content, item)}</li>)}
          </ul>
        </div>
      )}
      <article
        className="overflow-hidden rounded-2xl border border-white/10 shadow-2xl"
        style={{ backgroundColor: secondary, fontFamily: fontStack(content.theme?.font) }}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {content.theme?.logoUrl && (
              <img src={content.theme.logoUrl} alt="" className="h-9 w-auto max-w-[8rem] object-contain" />
            )}
            <p className="truncate text-sm font-semibold text-white">{content.meta?.title || page.title}</p>
          </div>
          <nav className="flex flex-wrap gap-2">
            {(content.navigation ?? []).map(item => {
              const slug = item.href === '/' ? 'home' : item.href.replace(/^\//, '');
              return (
                <button
                  key={`${item.href}-${item.label}`}
                  type="button"
                  className="rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
                  onClick={() => onNavigate?.(slug)}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>
        {page.sections.map((section, index) => {
          const node = (
            <SectionView
              section={section}
              primary={primary}
              onNavigate={onNavigate}
              onSubmitInquiry={onSubmitInquiry}
              bookingPath={bookingPath}
            />
          );
          return (
            <Fragment key={section.id}>
              {betweenSections?.(index)}
              {frameSection ? frameSection(section, index, node) : node}
            </Fragment>
          );
        })}
        {betweenSections?.(page.sections.length)}
      </article>
    </div>
  );
}
