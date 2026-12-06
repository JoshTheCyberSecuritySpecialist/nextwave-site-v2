import { supabase } from './supabase';
import { bookingError } from './crm-booking';

export type BookingTheme = 'light' | 'dark';

export type BookingAppearance = {
  version?: number;
  logo_path: string | null;
  heading: string | null;
  welcome_message: string | null;
  accent_color: string | null;
  theme: BookingTheme;
  button_label: string | null;
};

export type BookingLogoOption = {
  id: string;
  storage_path: string;
  alt_text: string | null;
};

export type BookingAppearanceState = {
  draft: BookingAppearance;
  published: BookingAppearance | null;
  defaults: BookingAppearance;
  updated_at: string | null;
  logos: BookingLogoOption[];
};

const HEX = /^#[0-9A-Fa-f]{6}$/;

export function paintColor(value: string | null | undefined) {
  return value && HEX.test(value) ? value : undefined;
}

export function contrastText(hex: string | null | undefined) {
  const color = paintColor(hex);
  if (!color) return '#ffffff';
  const r = Number.parseInt(color.slice(1, 3), 16);
  const g = Number.parseInt(color.slice(3, 5), 16);
  const b = Number.parseInt(color.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0A0F1E' : '#ffffff';
}

export function emptyAppearance(overrides: Partial<BookingAppearance> = {}): BookingAppearance {
  return {
    version: 1,
    logo_path: null,
    heading: null,
    welcome_message: null,
    accent_color: '#2283B8',
    theme: 'dark',
    button_label: 'Book appointment',
    ...overrides,
  };
}

export function normalizeAppearanceInput(input: BookingAppearance): BookingAppearance {
  const accent = input.accent_color?.trim() || null;
  if (accent && !HEX.test(accent)) throw Error('Accent color must be a six-digit hex value.');
  let logo = input.logo_path?.trim() || null;
  if (logo && logo.length > 500) throw Error('Logo path is too long.');
  if (logo && /^assets\//i.test(logo)) logo = `/${logo}`;
  if (logo && !/^(https:\/\/|\/)/i.test(logo)) throw Error('Logo must be an https URL or a path starting with /.');
  const heading = input.heading?.trim() || null;
  if (heading && heading.length > 200) throw Error('Heading is too long.');
  const welcome = input.welcome_message?.trim() || null;
  if (welcome && welcome.length > 2000) throw Error('Welcome message is too long.');
  const button = input.button_label?.trim() || null;
  if (button && button.length > 80) throw Error('Button label is too long.');
  const theme = input.theme === 'light' ? 'light' : 'dark';
  return {
    version: 1,
    logo_path: logo,
    heading,
    welcome_message: welcome,
    accent_color: accent ? accent.toUpperCase() : null,
    theme,
    button_label: button,
  };
}

function asAppearance(value: unknown, fallback?: BookingAppearance): BookingAppearance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return fallback ?? emptyAppearance();
  }
  const row = value as Record<string, unknown>;
  const theme = row.theme === 'light' ? 'light' : 'dark';
  return {
    version: 1,
    logo_path: typeof row.logo_path === 'string' ? row.logo_path : null,
    heading: typeof row.heading === 'string' ? row.heading : null,
    welcome_message: typeof row.welcome_message === 'string' ? row.welcome_message : null,
    accent_color: typeof row.accent_color === 'string' ? row.accent_color : null,
    theme,
    button_label: typeof row.button_label === 'string' ? row.button_label : null,
  };
}

function parseState(data: unknown): BookingAppearanceState {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('booking appearance is not available');
  const row = data as Record<string, unknown>;
  const defaults = asAppearance(row.defaults);
  const logos = Array.isArray(row.logos)
    ? row.logos.filter((item): item is BookingLogoOption => {
      if (!item || typeof item !== 'object') return false;
      const logo = item as Record<string, unknown>;
      return typeof logo.id === 'string' && typeof logo.storage_path === 'string';
    }).map(item => ({
      id: item.id,
      storage_path: item.storage_path,
      alt_text: typeof item.alt_text === 'string' ? item.alt_text : null,
    }))
    : [];
  return {
    draft: asAppearance(row.draft, defaults),
    published: row.published == null ? null : asAppearance(row.published, defaults),
    defaults,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
    logos,
  };
}

export function appearanceError(error: unknown, fallback: string) {
  const details = error && typeof error === 'object' ? error as { message?: string; code?: string } : {};
  const message = details.message ?? (error instanceof Error ? error.message : '');
  if (message.includes('unauthorized')) return 'You do not have permission to edit booking appearance.';
  if (message.includes('invalid appearance')) return 'Check the appearance fields and try again.';
  if (message.includes('Accent color') || message.includes('Logo') || message.includes('Heading') || message.includes('Welcome') || message.includes('Button')) {
    return message;
  }
  return bookingError(error, fallback);
}

export async function getBookingAppearance(organizationId: string) {
  const { data, error } = await supabase.rpc('booking_appearance_get', { p_organization_id: organizationId });
  if (error) throw error;
  return parseState(data);
}

export async function saveBookingAppearanceDraft(organizationId: string, appearance: BookingAppearance) {
  const payload = normalizeAppearanceInput(appearance);
  const { data, error } = await supabase.rpc('booking_appearance_save_draft', {
    p_organization_id: organizationId,
    p_appearance: payload,
  });
  if (error) throw error;
  const row = (data && typeof data === 'object' ? data : {}) as {
    draft?: unknown;
    published?: unknown;
    updated_at?: unknown;
  };
  return {
    draft: asAppearance(row.draft, payload),
    published: row.published == null ? null : asAppearance(row.published),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

export async function publishBookingAppearance(organizationId: string) {
  const { data, error } = await supabase.rpc('booking_appearance_publish', { p_organization_id: organizationId });
  if (error) throw error;
  const row = (data && typeof data === 'object' ? data : {}) as {
    draft?: unknown;
    published?: unknown;
    updated_at?: unknown;
  };
  return {
    draft: asAppearance(row.draft),
    published: row.published == null ? null : asAppearance(row.published),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

export async function resetBookingAppearance(organizationId: string) {
  const { data, error } = await supabase.rpc('booking_appearance_reset', { p_organization_id: organizationId });
  if (error) throw error;
  return parseState(data);
}
