/** Versioned website content schema for generated drafts. Schema version 1. */

export const WEBSITE_SCHEMA_VERSION = 1;

export const PAGE_TYPES = Object.freeze(['home', 'about', 'services', 'contact']);
export const SECTION_TYPES = Object.freeze([
  'hero',
  'about',
  'services_list',
  'contact_cta',
  'contact_form',
  'hours',
  'faq',
  'steps',
  'text',
  'gallery',
]);

const HEX = /^#[0-9A-Fa-f]{6}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const INTERNAL_HREF = /^\/[A-Za-z0-9/_-]*$/;
const IMAGE_URL = /^(https:\/\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+|\/[A-Za-z0-9._~/-]*)$/;
const FONT_NAMES = new Set(['Source Sans 3', 'IBM Plex Sans', 'Libre Franklin', 'Source Serif 4']);

function text(value, max, { required = false, min = 0 } = {}) {
  if (value == null || value === '') {
    if (required) throw Error('Invalid website content');
    return '';
  }
  if (typeof value !== 'string') throw Error('Invalid website content');
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) throw Error('Invalid website content');
  return trimmed;
}

function assertNoFabrication(value) {
  const blocked = /\b(testimonial|award-winning|guaranteed results|#1 rated|years of experience|licensed and insured)\b/i;
  if (blocked.test(value)) throw Error('Invalid website content');
}

function validateImageUrl(value) {
  const url = text(value, 500);
  if (!url) return undefined;
  if (!IMAGE_URL.test(url)) throw Error('Invalid website content');
  return url;
}

function validateSection(section) {
  if (!section || typeof section !== 'object' || Array.isArray(section)) throw Error('Invalid website content');
  const type = text(section.type, 40, { required: true });
  if (!SECTION_TYPES.includes(type)) throw Error('Invalid website content');
  const id = text(section.id, 80, { required: true, min: 2 });
  if (!SLUG.test(id)) throw Error('Invalid website content');
  const title = text(section.title, 120);
  const body = text(section.body, 4000);
  const ctaLabel = text(section.ctaLabel, 80);
  const ctaHref = text(section.ctaHref, 200);
  if (ctaHref && !(INTERNAL_HREF.test(ctaHref) || ctaHref.startsWith('mailto:') || ctaHref.startsWith('tel:'))) {
    throw Error('Invalid website content');
  }
  const imageUrl = validateImageUrl(section.imageUrl);
  assertNoFabrication(`${title}\n${body}`);
  const items = Array.isArray(section.items) ? section.items.slice(0, 12).map((item, index) => {
    if (!item || typeof item !== 'object') throw Error('Invalid website content');
    const name = text(item.name, 120, { required: true, min: 1 });
    const description = text(item.description, 800);
    const itemImage = validateImageUrl(item.imageUrl);
    assertNoFabrication(`${name}\n${description}`);
    return {
      name,
      description,
      key: text(item.key, 40) || `item-${index + 1}`,
      ...(itemImage ? { imageUrl: itemImage } : {}),
    };
  }) : [];
  return {
    id,
    type,
    title: title || undefined,
    body: body || undefined,
    ctaLabel: ctaLabel || undefined,
    ctaHref: ctaHref || undefined,
    imageUrl,
    items,
    hidden: section.hidden === true,
  };
}

function validatePage(page) {
  if (!page || typeof page !== 'object' || Array.isArray(page)) throw Error('Invalid website content');
  const type = text(page.type, 40, { required: true });
  if (!PAGE_TYPES.includes(type)) throw Error('Invalid website content');
  const slug = text(page.slug, 63, { required: true, min: 1 });
  if (type === 'home' ? slug !== 'home' : !SLUG.test(slug)) throw Error('Invalid website content');
  const title = text(page.title, 120, { required: true, min: 2 });
  const description = text(page.description, 320);
  assertNoFabrication(`${title}\n${description}`);
  if (!Array.isArray(page.sections) || page.sections.length < 1 || page.sections.length > 12) {
    throw Error('Invalid website content');
  }
  const sections = page.sections.map(validateSection);
  const ids = new Set(sections.map(section => section.id));
  if (ids.size !== sections.length) throw Error('Invalid website content');
  return {
    type,
    slug,
    title,
    description: description || undefined,
    sections,
  };
}

/**
 * Validates AI or fixture website content. Throws `Invalid website content` on failure.
 * @returns {{ schemaVersion: number, pages: object[], theme: object, navigation: object[], meta: object }}
 */
export function validateWebsiteContent(raw, { maxPages = 3 } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid website content');
  const schemaVersion = Number(raw.schemaVersion ?? raw.schema_version ?? WEBSITE_SCHEMA_VERSION);
  if (schemaVersion !== WEBSITE_SCHEMA_VERSION) throw Error('Invalid website content');
  if (!Array.isArray(raw.pages) || raw.pages.length < 1 || raw.pages.length > maxPages) {
    throw Error('Invalid website content');
  }
  const pages = raw.pages.map(validatePage);
  const slugs = new Set(pages.map(page => page.slug));
  if (slugs.size !== pages.length) throw Error('Invalid website content');
  if (!pages.some(page => page.type === 'home' && page.slug === 'home')) throw Error('Invalid website content');

  const themeIn = raw.theme && typeof raw.theme === 'object' ? raw.theme : {};
  const primary = text(themeIn.primary, 7) || '#2283B8';
  const secondary = text(themeIn.secondary, 7) || '#0A0F1E';
  const fontRaw = text(themeIn.font, 80) || 'Source Sans 3';
  const font = FONT_NAMES.has(fontRaw) ? fontRaw : 'Source Sans 3';
  const logoUrl = validateImageUrl(themeIn.logoUrl);
  if (!HEX.test(primary) || !HEX.test(secondary)) throw Error('Invalid website content');

  const navigation = Array.isArray(raw.navigation)
    ? raw.navigation.slice(0, maxPages).map((item, index) => {
      const label = text(item?.label, 40, { required: true, min: 1 });
      const href = text(item?.href, 80, { required: true, min: 1 });
      if (!INTERNAL_HREF.test(href)) throw Error('Invalid website content');
      return { label, href, order: index };
    })
    : pages.map((page, index) => ({
      label: page.type === 'home' ? 'Home' : page.title.slice(0, 40),
      href: page.slug === 'home' ? '/' : `/${page.slug}`,
      order: index,
    }));

  const metaIn = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  const metaTitle = text(metaIn.title, 120) || pages[0].title;
  const metaDescription = text(metaIn.description, 320) || pages[0].description || '';

  return {
    schemaVersion: WEBSITE_SCHEMA_VERSION,
    pages,
    theme: { primary, secondary, font, ...(logoUrl ? { logoUrl } : {}) },
    navigation,
    meta: { title: metaTitle, description: metaDescription },
    unfinished: Array.isArray(raw.unfinished)
      ? raw.unfinished.map(item => text(item, 120)).filter(Boolean).slice(0, 20)
      : [],
  };
}

/** Industry strings that select the Tattoo shop website template. */
export function isTattooShopIndustry(industry) {
  if (typeof industry !== 'string') return false;
  return /\btattoo\b/i.test(industry.trim());
}

function fixtureTattooWebsiteContent({ name, summary, maxPages, bookHref }) {
  const primaryCta = bookHref
    ? { ctaLabel: 'Book a consult', ctaHref: bookHref }
    : { ctaLabel: 'Request a consult', ctaHref: '/contact' };
  const pages = [
    {
      type: 'home',
      slug: 'home',
      title: name,
      description: summary.slice(0, 160),
      sections: [
        {
          id: 'hero',
          type: 'hero',
          title: name,
          body: summary,
          ...primaryCta,
          items: [],
        },
        {
          id: 'about-shop',
          type: 'about',
          title: `About ${name}`,
          body: 'Replace this example with who you are and what you do.',
          items: [],
        },
        {
          id: 'portfolio',
          type: 'gallery',
          title: 'Recent work',
          body: 'Add photos of healed work your shop is proud to show.',
          items: [
            { key: 'photo-1', name: 'Portfolio photo 1', description: 'Add a short caption.' },
            { key: 'photo-2', name: 'Portfolio photo 2', description: 'Add a short caption.' },
            { key: 'photo-3', name: 'Portfolio photo 3', description: 'Add a short caption.' },
          ],
        },
        {
          id: 'how-it-works',
          type: 'steps',
          title: 'How booking works',
          body: 'Keep these steps honest for your shop.',
          items: [
            { key: 'step-1', name: 'Share your idea', description: 'Send references, placement, size, and timing that works for you.' },
            { key: 'step-2', name: 'Consult and design', description: 'Confirm style, budget range, and whether a deposit is required.' },
            { key: 'step-3', name: 'Session day', description: 'Arrive on time for the appointment you booked.' },
          ],
        },
        {
          id: 'home-cta',
          type: 'contact_cta',
          title: 'Ready to book?',
          body: bookHref
            ? 'Open the booking page to choose a consult or session time.'
            : 'Send a message with your idea and preferred timing.',
          ...primaryCta,
          items: [],
        },
      ],
    },
    {
      type: 'services',
      slug: 'services',
      title: 'Styles and services',
      description: `Tattoo services at ${name}.`,
      sections: [
        {
          id: 'styles',
          type: 'services_list',
          title: 'What we tattoo',
          body: 'Replace these labels with the styles and services your shop actually offers.',
          items: [
            { key: 'custom', name: 'Custom tattoos', description: 'Original pieces designed with you before the session.' },
            { key: 'cover-up', name: 'Cover-ups', description: 'Plan a redesign that works with existing ink.' },
            { key: 'touch-up', name: 'Touch-ups', description: 'Refresh healed work when your artist recommends it.' },
          ],
        },
        {
          id: 'shop-faq',
          type: 'faq',
          title: 'Common questions',
          body: 'Edit answers to match your shop policies.',
          items: [
            { key: 'faq-1', name: 'Do I need a deposit?', description: 'Add your deposit and cancellation policy here.' },
            { key: 'faq-2', name: 'How do I prepare?', description: 'List aftercare basics and what to bring on the day.' },
            { key: 'faq-3', name: 'Can I bring references?', description: 'Yes. Clear photos and size notes help the consult.' },
          ],
        },
      ],
    },
    {
      type: 'contact',
      slug: 'contact',
      title: 'Contact',
      description: `Contact ${name}.`,
      sections: [
        {
          id: 'visit',
          type: 'text',
          title: 'Visit the shop',
          body: 'Add your real street address, neighborhood, and how guests should arrive. Do not invent a location.',
          items: [],
        },
        {
          id: 'contact-form',
          type: 'contact_form',
          title: 'Send a message',
          body: 'Messages go to the shop inbox. This does not create a CRM customer record.',
          items: [],
        },
        {
          id: 'hours',
          type: 'hours',
          title: 'Studio hours',
          body: 'Replace with your real weekly hours before publishing.',
          items: [
            { key: 'day-1', name: 'Tuesday to Saturday', description: 'By appointment' },
            { key: 'day-2', name: 'Sunday and Monday', description: 'Closed' },
          ],
        },
        ...(bookHref ? [{
          id: 'contact-book',
          type: 'contact_cta',
          title: 'Book online',
          body: 'Choose a consult or session on the booking page.',
          ctaLabel: 'Book a consult',
          ctaHref: bookHref,
          items: [],
        }] : []),
      ],
    },
  ].slice(0, Math.max(1, Math.min(maxPages, 3)));

  return validateWebsiteContent({
    schemaVersion: WEBSITE_SCHEMA_VERSION,
    pages,
    theme: { primary: '#C9A227', secondary: '#0A0A0A', font: 'Source Sans 3' },
    navigation: pages.map((page, index) => ({
      label: page.type === 'home' ? 'Home' : page.title,
      href: page.slug === 'home' ? '/' : `/${page.slug}`,
      order: index,
    })),
    meta: { title: `${name} | Tattoo shop`, description: summary.slice(0, 160) },
    unfinished: ['Tattoo shop fixture draft — replace copy and hours before publishing.'],
  }, { maxPages });
}

export function fixtureWebsiteContent({ businessName, industry, description, maxPages = 3, bookingPath = '' } = {}) {
  const name = text(businessName, 200, { required: true, min: 1 });
  const industryLabel = text(industry, 120) || 'local services';
  const summary = text(description, 800) || `${name} provides ${industryLabel} with clear communication and reliable scheduling.`;
  const bookHref = typeof bookingPath === 'string' && INTERNAL_HREF.test(bookingPath) ? bookingPath : '';
  if (isTattooShopIndustry(industryLabel)) {
    return fixtureTattooWebsiteContent({ name, summary, maxPages, bookHref });
  }
  const primaryCta = bookHref
    ? { ctaLabel: 'Book an appointment', ctaHref: bookHref }
    : { ctaLabel: 'Contact us', ctaHref: '/contact' };
  const pages = [
    {
      type: 'home',
      slug: 'home',
      title: name,
      description: summary.slice(0, 160),
      sections: [
        {
          id: 'hero',
          type: 'hero',
          title: name,
          body: summary,
          ...primaryCta,
          items: [],
        },
        {
          id: 'about-teaser',
          type: 'about',
          title: `About ${name}`,
          body: `${name} focuses on ${industryLabel}. Content below is a labeled fixture draft for testing, not live AI output.`,
          items: [],
        },
      ],
    },
    {
      type: 'services',
      slug: 'services',
      title: 'Services',
      description: `Services offered by ${name}.`,
      sections: [
        {
          id: 'services',
          type: 'services_list',
          title: 'What we offer',
          body: 'Service details come from your business intake. Replace placeholder copy before publishing.',
          items: [
            { key: 'service-1', name: 'Primary service', description: 'Describe this service in intake before publishing.' },
            { key: 'service-2', name: 'Follow-up service', description: 'Add a short description customers will understand.' },
          ],
        },
      ],
    },
    {
      type: 'contact',
      slug: 'contact',
      title: 'Contact',
      description: `Contact ${name}.`,
      sections: [
        {
          id: 'contact-form',
          type: 'contact_form',
          title: 'Send a message',
          body: 'Messages go to the business inbox. This does not create a CRM customer record.',
          items: [],
        },
        ...(bookHref ? [{
          id: 'contact-book',
          type: 'contact_cta',
          title: 'Prefer to book online?',
          body: 'Choose a service and time on the booking page.',
          ctaLabel: 'Open booking',
          ctaHref: bookHref,
          items: [],
        }] : []),
      ],
    },
  ].slice(0, Math.max(1, Math.min(maxPages, 3)));

  return validateWebsiteContent({
    schemaVersion: WEBSITE_SCHEMA_VERSION,
    pages,
    theme: { primary: '#2283B8', secondary: '#0A0F1E', font: 'Source Sans 3' },
    navigation: pages.map((page, index) => ({
      label: page.type === 'home' ? 'Home' : page.title,
      href: page.slug === 'home' ? '/' : `/${page.slug}`,
      order: index,
    })),
    meta: { title: name, description: summary.slice(0, 160) },
    unfinished: ['Fixture draft — replace with AI generation when GEMINI_API_KEY is configured.'],
  }, { maxPages });
}
