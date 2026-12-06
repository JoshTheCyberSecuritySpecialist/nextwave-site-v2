export type WebsiteTemplate = {
  id: string;
  label: string;
  blurb: string;
  industry: string;
  brandPrimary: string;
  brandSecondary: string;
  typographyPreference: string;
  styleDirection: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  lookId: string;
};

export const WEBSITE_TEMPLATES: readonly WebsiteTemplate[];
export function websiteTemplateById(id: string): WebsiteTemplate | null;
export function websiteTemplateIdFromIndustry(industry: string): string;
