-- Auto-generated verify path for Main Street tattoo template.
-- Seeds intake-equivalent profile, saves draft, publishes, returns public page.

insert into public.business_profiles (
  organization_id, public_name, industry, description, timezone,
  brand_primary, brand_secondary, style_direction, typography_preference,
  primary_cta_label, primary_cta_href, intake_complete, updated_at
) values (
  'd5dde539-a5ae-4228-9303-be2525f84931',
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
  if not exists (select 1 from public.websites where id = '19c576c8-b44e-44fe-bb28-c0f05f6aafeb' and draft_revision_id is not null) then
    insert into public.website_revisions (
      website_id, organization_id, revision_number, schema_version, state, content, page_count
    ) values (
      '19c576c8-b44e-44fe-bb28-c0f05f6aafeb', 'd5dde539-a5ae-4228-9303-be2525f84931', 1, 1, 'draft',
      jsonb_build_object(
        'pages', '[]'::jsonb,
        'theme', jsonb_build_object('primary', '#2283B8'),
        'navigation', '[]'::jsonb,
        'meta', jsonb_build_object('title', 'main street tattoos', 'description', '')
      ),
      0
    ) returning id into rev_id;
    update public.websites set draft_revision_id = rev_id, updated_at = now() where id = '19c576c8-b44e-44fe-bb28-c0f05f6aafeb';
  end if;
end;
$seed$;

select public.website_save_draft(
  'd5dde539-a5ae-4228-9303-be2525f84931'::uuid,
  '4e6055b6-7371-4052-8cee-7a37767724c3'::uuid,
  (select draft_revision_id from public.websites where id = '19c576c8-b44e-44fe-bb28-c0f05f6aafeb'),
  '{"schemaVersion":1,"pages":[{"type":"home","slug":"home","title":"main street tattoos","description":"Custom tattoos and consult-first booking in Daytona Beach.","sections":[{"id":"hero","type":"hero","title":"main street tattoos","body":"Custom tattoos and consult-first booking in Daytona Beach.","ctaLabel":"Book a consult","ctaHref":"/book/main-street-tattoos","items":[],"hidden":false},{"id":"about-shop","type":"about","title":"About main street tattoos","body":"main street tattoos is a tattoo shop draft. Replace this with your studio story, artists, and house style before publishing.","items":[],"hidden":false},{"id":"how-it-works","type":"steps","title":"How booking works","body":"Keep these steps honest for your shop.","items":[{"name":"Share your idea","description":"Send references, placement, size, and timing that works for you.","key":"step-1"},{"name":"Consult and design","description":"Confirm style, budget range, and whether a deposit is required.","key":"step-2"},{"name":"Session day","description":"Arrive on time for the appointment you booked.","key":"step-3"}],"hidden":false},{"id":"home-cta","type":"contact_cta","title":"Ready to book?","body":"Open the booking page to choose a consult or session time.","ctaLabel":"Book a consult","ctaHref":"/book/main-street-tattoos","items":[],"hidden":false}]},{"type":"services","slug":"services","title":"Styles and services","description":"Tattoo services at main street tattoos.","sections":[{"id":"styles","type":"services_list","title":"What we tattoo","body":"Replace these labels with the styles and services your shop actually offers.","items":[{"name":"Custom tattoos","description":"Original pieces designed with you before the session.","key":"custom"},{"name":"Cover-ups","description":"Plan a redesign that works with existing ink.","key":"cover-up"},{"name":"Touch-ups","description":"Refresh healed work when your artist recommends it.","key":"touch-up"}],"hidden":false},{"id":"shop-faq","type":"faq","title":"Common questions","body":"Edit answers to match your shop policies.","items":[{"name":"Do I need a deposit?","description":"Add your deposit and cancellation policy here.","key":"faq-1"},{"name":"How do I prepare?","description":"List aftercare basics and what to bring on the day.","key":"faq-2"},{"name":"Can I bring references?","description":"Yes. Clear photos and size notes help the consult.","key":"faq-3"}],"hidden":false}]},{"type":"contact","slug":"contact","title":"Contact","description":"Contact main street tattoos.","sections":[{"id":"contact-form","type":"contact_form","title":"Send a message","body":"Messages go to the shop inbox. This does not create a CRM customer record.","items":[],"hidden":false},{"id":"hours","type":"hours","title":"Studio hours","body":"Replace with your real weekly hours before publishing.","items":[{"name":"Tuesday to Saturday","description":"By appointment","key":"day-1"},{"name":"Sunday and Monday","description":"Closed","key":"day-2"}],"hidden":false},{"id":"contact-book","type":"contact_cta","title":"Book online","body":"Choose a consult or session on the booking page.","ctaLabel":"Open booking","ctaHref":"/book/main-street-tattoos","items":[],"hidden":false}]}],"theme":{"primary":"#C9A227","secondary":"#0A0A0A","font":"Source Sans 3"},"navigation":[{"label":"Home","href":"/","order":0},{"label":"Styles and services","href":"/services","order":1},{"label":"Contact","href":"/contact","order":2}],"meta":{"title":"main street tattoos | Tattoo shop","description":"Custom tattoos and consult-first booking in Daytona Beach."},"unfinished":[]}'::jsonb,
  3
) as saved;

select public.website_publish(
  'd5dde539-a5ae-4228-9303-be2525f84931'::uuid,
  '4e6055b6-7371-4052-8cee-7a37767724c3'::uuid,
  (select draft_revision_id from public.websites where organization_id = 'd5dde539-a5ae-4228-9303-be2525f84931')
) as published;

select public.website_public_page('main-street-tattoos') as page;
