import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateWebsiteContent } from '../server/website-schema.mjs';
import {
  applyLook,
  assessPublishIssues,
  insertSection,
  moveItem,
  moveSectionBy,
  patchSection,
  patchTheme,
  placeholderKey,
  removeSection,
  syncPlaceholders,
} from '../src/lib/website-sections.mjs';

function siteWithHeroAndServices() {
  return validateWebsiteContent({
    schemaVersion: 1,
    pages: [{
      type: 'home',
      slug: 'home',
      title: 'Harbor Dental',
      description: 'Family dentistry with clear scheduling.',
      sections: [
        {
          id: 'hero',
          type: 'hero',
          title: 'Harbor Dental',
          body: 'Family dentistry with clear scheduling and practical aftercare.',
          ctaLabel: 'Contact us',
          ctaHref: '/contact',
          items: [],
        },
        {
          id: 'services',
          type: 'services_list',
          title: 'What we offer',
          body: 'Care for local patients.',
          items: [{ key: 'cleanings', name: 'Cleanings', description: 'Routine visits for local patients.' }],
        },
      ],
    }],
    theme: { primary: '#2283B8', secondary: '#0A0F1E', font: 'Source Sans 3' },
    navigation: [{ label: 'Home', href: '/' }],
    meta: { title: 'Harbor Dental', description: 'Family dentistry with clear scheduling.' },
    unfinished: ['Fixture draft stays until generation replaces it.'],
  }, { maxPages: 3 });
}

test('dragging an FAQ between hero and services keeps the edit after validation', () => {
  const published = siteWithHeroAndServices();
  const inserted = insertSection(published, 'home', 1, 'faq');
  const faqId = inserted.sectionId;
  assert.deepEqual(inserted.content.pages[0].sections.map(section => section.type), ['hero', 'faq', 'services_list']);
  assert.ok(inserted.content.unfinished.includes(placeholderKey(faqId)));
  assert.ok(inserted.content.unfinished.some(item => /Fixture draft/.test(item)));

  const edited = patchSection(inserted.content, 'home', faqId, {
    title: 'Questions from patients',
    body: 'Answers the front desk can stand behind.',
    items: [{ key: 'question-1', name: 'Do you take new patients?', description: 'Yes. Call the office and we will find the next opening.' }],
  });
  const saved = validateWebsiteContent(edited, { maxPages: 3 });

  assert.equal(saved.pages[0].sections[1].id, faqId);
  assert.equal(saved.pages[0].sections[1].type, 'faq');
  assert.equal(saved.pages[0].sections[1].items[0].name, 'Do you take new patients?');
  assert.equal(saved.pages[0].sections[1].items[0].description, 'Yes. Call the office and we will find the next opening.');
  assert.equal(saved.unfinished.includes(placeholderKey(faqId)), false);
  assert.deepEqual(published.pages[0].sections.map(section => section.type), ['hero', 'services_list']);
});

test('Add section here and Move up use the same section order', () => {
  const start = siteWithHeroAndServices();
  const added = insertSection(start, 'home', 2, 'faq');
  const moved = moveSectionBy(added.content, 'home', added.sectionId, -1);
  assert.deepEqual(moved.pages[0].sections.map(section => section.type), ['hero', 'faq', 'services_list']);
  assert.throws(() => removeSection({
    ...moved,
    pages: [{ ...moved.pages[0], sections: [moved.pages[0].sections[0]] }],
  }, 'home', 'hero'), /at least one section/);
});

test('a starter look can update colors without replacing sections', () => {
  const start = siteWithHeroAndServices();
  const colorsOnly = applyLook(start, 'studio', { replaceSections: false });
  assert.equal(colorsOnly.theme.primary, '#08C6CC');
  assert.equal(colorsOnly.theme.secondary, '#070909');
  assert.deepEqual(colorsOnly.pages[0].sections.map(section => section.id), ['hero', 'services']);

  const replaced = applyLook(start, 'charter', { replaceSections: true });
  assert.equal(replaced.theme.primary, '#00CFFF');
  assert.equal(replaced.theme.secondary, '#020617');
  assert.deepEqual(replaced.pages[0].sections.map(section => section.type), ['hero', 'steps', 'services_list', 'hours', 'faq', 'contact_cta']);
  assert.ok(replaced.unfinished.some(item => item.startsWith('placeholder:')));
  assert.equal(validateWebsiteContent(replaced, { maxPages: 3 }).pages[0].sections.length, 6);
});

test('published Book Now links fall back to contact when booking is off', async () => {
  const renderer = await readFile(new URL('../src/components/website/WebsiteRenderer.tsx', import.meta.url), 'utf8');
  assert.match(renderer, /bookingPath \|\| '\/contact'/);
  assert.match(renderer, /href\.startsWith\('\/book\/'\)/);
  const studio = await readFile(new URL('../src/pages/crm/WebsiteStudio.tsx', import.meta.url), 'utf8');
  assert.match(studio, /getBookingPublication/);
  assert.match(studio, /Book buttons go to Contact/);
  assert.match(studio, /Save your draft before publishing/);
  const generator = await readFile(new URL('../server/website-generator.mjs', import.meta.url), 'utf8');
  assert.match(generator, /booking_published/);
});

test('tattoo look and fixture unfinished clear after owners replace example copy', () => {
  const start = {
    ...siteWithHeroAndServices(),
    unfinished: ['Tattoo shop fixture draft — replace copy and hours before publishing.'],
  };
  const tattoo = applyLook(start, 'tattoo', { replaceSections: true });
  assert.equal(tattoo.theme.primary, '#C9A227');
  assert.deepEqual(tattoo.pages[0].sections.map(section => section.type), ['hero', 'about', 'gallery', 'steps', 'services_list', 'faq', 'contact_cta']);
  assert.ok(tattoo.unfinished.some(item => item.startsWith('placeholder:')));
  assert.equal(tattoo.unfinished.includes('Tattoo shop fixture draft — replace copy and hours before publishing.'), false);

  const cleaned = structuredClone(tattoo);
  for (const page of cleaned.pages) {
    for (const section of page.sections) {
      section.title = `${section.type} ready`;
      section.body = 'Owner-written copy for publishing.';
      section.ctaLabel = section.ctaLabel ? 'Contact us' : section.ctaLabel;
      section.ctaHref = section.ctaHref || '/contact';
      section.items = (section.items || []).map((item, index) => ({
        ...item,
        name: `Item ${index + 1}`,
        description: 'Ready for customers.',
        imageUrl: section.type === 'gallery' ? `https://cdn.example.test/photo-${index + 1}.jpg` : item.imageUrl,
      }));
    }
  }
  const synced = syncPlaceholders(cleaned);
  assert.deepEqual(synced.unfinished, []);

  const branded = patchTheme(synced, { primary: '#AABBCC', secondary: '#111111', font: 'IBM Plex Sans', logoUrl: 'https://cdn.example.test/logo.png' });
  assert.equal(branded.theme.primary, '#AABBCC');
  assert.equal(branded.theme.font, 'IBM Plex Sans');
  assert.equal(branded.theme.logoUrl, 'https://cdn.example.test/logo.png');

  const gallery = branded.pages[0].sections.find(section => section.type === 'gallery');
  const reordered = moveItem(branded, 'home', gallery.id, 0, 2);
  assert.equal(reordered.pages[0].sections.find(section => section.type === 'gallery').items[2].name, 'Item 1');

  const withBookingCta = patchSection(branded, 'home', branded.pages[0].sections.find(section => section.type === 'contact_cta').id, {
    ctaHref: '/book/ink-harbor',
    ctaLabel: 'Book a consult',
  });
  const issues = assessPublishIssues(withBookingCta, { bookingPath: null });
  assert.equal(issues.canPublish, true);
  assert.ok(issues.warnings.some(item => /booking page is off/i.test(item.message)));
});

test('studio source keeps outline, branding, and mobile panes', async () => {
  const studio = await readFile(new URL('../src/components/website/SectionStudio.tsx', import.meta.url), 'utf8');
  assert.match(studio, /Section outline/);
  assert.match(studio, /Site branding/);
  assert.match(studio, /WebsiteMediaPicker/);
  assert.match(studio, /Outline/);
  assert.match(studio, /scrollIntoView/);
  const page = await readFile(new URL('../src/pages/crm/WebsiteStudio.tsx', import.meta.url), 'utf8');
  assert.match(page, /Before you publish/);
  assert.match(page, /Open site/);
  assert.match(page, /Copy link/);
  assert.match(page, /assessPublishIssues/);
});
