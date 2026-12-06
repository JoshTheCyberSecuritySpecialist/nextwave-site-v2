import { writeFileSync } from 'node:fs';
import { fixtureWebsiteContent } from '../server/website-schema.mjs';

const org = 'd5dde539-a5ae-4228-9303-be2525f84931';
const user = '4e6055b6-7371-4052-8cee-7a37767724c3';
const site = '19c576c8-b44e-44fe-bb28-c0f05f6aafeb';

const content = fixtureWebsiteContent({
  businessName: 'main street tattoos',
  industry: 'Tattoo shop',
  description: 'Custom tattoos and consult-first booking in Daytona Beach.',
  maxPages: 3,
  bookingPath: '/book/main-street-tattoos',
});
content.unfinished = [];

const json = JSON.stringify(content).replaceAll("'", "''");

const sql = `-- Auto-generated verify path for Main Street tattoo template.
-- Seeds intake-equivalent profile, saves draft, publishes, returns public page.

insert into public.business_profiles (
  organization_id, public_name, industry, description, timezone,
  brand_primary, brand_secondary, style_direction, typography_preference,
  primary_cta_label, primary_cta_href, intake_complete, updated_at
) values (
  '${org}',
  'main street tattoos',
  'Tattoo shop',
  'Custom tattoos and consult-first booking in Daytona Beach.',
  'America/New_York',
  '#C9A227',
  '#0A0A0A',
  'dark studio, bold type, portfolio-first',
  'Source Sans 3',
  'Book a consult',
  '/book/main-street-tattoos',
  true,
  now()
)
on conflict (organization_id) do update set
  public_name = excluded.public_name,
  industry = excluded.industry,
  description = excluded.description,
  brand_primary = excluded.brand_primary,
  brand_secondary = excluded.brand_secondary,
  style_direction = excluded.style_direction,
  typography_preference = excluded.typography_preference,
  primary_cta_label = excluded.primary_cta_label,
  primary_cta_href = excluded.primary_cta_href,
  intake_complete = true,
  updated_at = now();

do $seed$
declare
  rev_id uuid;
begin
  if not exists (select 1 from public.websites where id = '${site}' and draft_revision_id is not null) then
    insert into public.website_revisions (
      website_id, organization_id, revision_number, schema_version, state, content, page_count
    ) values (
      '${site}', '${org}', 1, 1, 'draft',
      jsonb_build_object(
        'pages', '[]'::jsonb,
        'theme', jsonb_build_object('primary', '#2283B8'),
        'navigation', '[]'::jsonb,
        'meta', jsonb_build_object('title', 'main street tattoos', 'description', '')
      ),
      0
    ) returning id into rev_id;
    update public.websites set draft_revision_id = rev_id, updated_at = now() where id = '${site}';
  end if;
end;
$seed$;

select public.website_save_draft(
  '${org}'::uuid,
  '${user}'::uuid,
  (select draft_revision_id from public.websites where id = '${site}'),
  '${json}'::jsonb,
  ${content.pages.length}
) as saved;

select public.website_publish(
  '${org}'::uuid,
  '${user}'::uuid,
  (select draft_revision_id from public.websites where organization_id = '${org}')
) as published;

select public.website_public_page('main-street-tattoos') as page;
`;

writeFileSync(new URL('./verify-main-street-tattoo-site.sql', import.meta.url), sql);
console.log('wrote verify-main-street-tattoo-site.sql');
