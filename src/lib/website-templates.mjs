/** Generic website intake templates. Tattoo shop is the first vertical preset. */

export const WEBSITE_TEMPLATES = Object.freeze([
  {
    id: 'general',
    label: 'General business',
    blurb: 'Standard local-business site structure.',
    industry: '',
    brandPrimary: '#2283B8',
    brandSecondary: '#0A0F1E',
    typographyPreference: 'Source Sans 3',
    styleDirection: 'clean professional',
    primaryCtaLabel: 'Contact us',
    primaryCtaHref: '/contact',
    lookId: 'neutral',
  },
  {
    id: 'tattoo-shop',
    label: 'Tattoo shop',
    blurb: 'Dark studio layout with consult booking, styles, FAQ, and hours.',
    industry: 'Tattoo shop',
    brandPrimary: '#C9A227',
    brandSecondary: '#0A0A0A',
    typographyPreference: 'Source Sans 3',
    styleDirection: 'dark studio, bold type, portfolio-first',
    primaryCtaLabel: 'Book a consult',
    primaryCtaHref: '/contact',
    lookId: 'tattoo',
  },
]);

export function websiteTemplateById(id) {
  return WEBSITE_TEMPLATES.find(entry => entry.id === id) ?? null;
}

export function websiteTemplateIdFromIndustry(industry) {
  if (typeof industry === 'string' && /\btattoo\b/i.test(industry)) return 'tattoo-shop';
  return 'general';
}
