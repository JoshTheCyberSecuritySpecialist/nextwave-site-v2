import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fixtureWebsiteContent, isTattooShopIndustry, validateWebsiteContent, WEBSITE_SCHEMA_VERSION } from '../server/website-schema.mjs';
import { LOOKS } from '../src/lib/website-sections.mjs';
import { WEBSITE_TEMPLATES, websiteTemplateIdFromIndustry } from '../src/lib/website-templates.mjs';

test('fixture content validates within page limits', () => {
  const content = fixtureWebsiteContent({
    businessName: 'Harbor Dental',
    industry: 'dentistry',
    description: 'Family dentistry with clear scheduling and practical aftercare guidance for local patients.',
    maxPages: 3,
  });
  assert.equal(content.schemaVersion, WEBSITE_SCHEMA_VERSION);
  assert.ok(content.pages.length <= 3);
  assert.ok(content.pages.some(page => page.slug === 'home'));
  assert.ok(content.unfinished.some(item => /fixture/i.test(item)));
});

test('tattoo shop industry selects the vertical fixture and studio look', () => {
  assert.equal(isTattooShopIndustry('Tattoo shop'), true);
  assert.equal(isTattooShopIndustry('dentistry'), false);
  assert.equal(websiteTemplateIdFromIndustry('Custom tattoo studio'), 'tattoo-shop');
  assert.ok(WEBSITE_TEMPLATES.some(entry => entry.id === 'tattoo-shop'));
  assert.ok(LOOKS.some(entry => entry.id === 'tattoo'));

  const content = fixtureWebsiteContent({
    businessName: 'Ink Harbor',
    industry: 'Tattoo shop',
    description: 'Custom tattoos, cover-ups, and consult-first booking for local clients.',
    maxPages: 3,
    bookingPath: '/book/ink-harbor',
  });
  assert.equal(content.theme.primary, '#C9A227');
  assert.equal(content.theme.secondary, '#0A0A0A');
  assert.ok(content.pages.some(page => page.slug === 'services'));
  const home = content.pages.find(page => page.slug === 'home');
  assert.ok(home.sections.some(section => section.type === 'steps'));
  assert.ok(home.sections.some(section => section.type === 'gallery'));
  assert.ok(home.sections.some(section => section.ctaHref === '/book/ink-harbor'));
  const services = content.pages.find(page => page.slug === 'services');
  assert.ok(services.sections.some(section => section.type === 'faq'));
  const contact = content.pages.find(page => page.slug === 'contact');
  assert.ok(contact.sections.some(section => section.type === 'text'));
  assert.ok(content.unfinished.some(item => /tattoo shop/i.test(item)));
});

test('website intake exposes the tattoo shop template picker', async () => {
  const source = await readFile(new URL('../src/pages/crm/WebsiteIntake.tsx', import.meta.url), 'utf8');
  assert.match(source, /WEBSITE_TEMPLATES/);
  assert.match(source, /Tattoo shop/);
  assert.match(source, /applyTemplate/);
});

test('validation rejects fabricated testimonials and oversized page counts', () => {
  const good = fixtureWebsiteContent({ businessName: 'Pine Plumbing', description: 'Residential plumbing repairs and maintenance for nearby neighborhoods with clear estimates.', maxPages: 3 });
  assert.throws(() => validateWebsiteContent({ ...good, pages: [...good.pages, ...good.pages] }, { maxPages: 3 }), /Invalid website content/);
  const bad = structuredClone(good);
  bad.pages[0].sections[0].body = 'We are award-winning and have glowing testimonials from hundreds of customers.';
  assert.throws(() => validateWebsiteContent(bad, { maxPages: 3 }), /Invalid website content/);
});
