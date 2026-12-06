-- Booking page appearance draft/publish (thin jsonb on organization_settings).
-- Public visitors see only booking_appearance_published; null keeps legacy defaults.

alter table public.organization_settings
  add column if not exists booking_appearance_draft jsonb,
  add column if not exists booking_appearance_published jsonb,
  add column if not exists booking_appearance_updated_at timestamptz;

alter table public.organization_settings
  drop constraint if exists organization_settings_booking_appearance_draft_object;
alter table public.organization_settings
  add constraint organization_settings_booking_appearance_draft_object
  check (booking_appearance_draft is null or jsonb_typeof(booking_appearance_draft) = 'object');

alter table public.organization_settings
  drop constraint if exists organization_settings_booking_appearance_published_object;
alter table public.organization_settings
  add constraint organization_settings_booking_appearance_published_object
  check (booking_appearance_published is null or jsonb_typeof(booking_appearance_published) = 'object');

create or replace function public.booking_normalize_appearance(p_appearance jsonb)
returns jsonb
language plpgsql
immutable
set search_path = pg_catalog, public
as $fn$
declare
  src jsonb := coalesce(p_appearance, '{}'::jsonb);
  logo text;
  heading text;
  welcome text;
  accent text;
  theme text;
  button text;
begin
  if jsonb_typeof(src) <> 'object' then
    raise exception 'invalid appearance';
  end if;

  logo := nullif(btrim(coalesce(src->>'logo_path', '')), '');
  if logo is not null then
    if length(logo) > 500 then raise exception 'invalid appearance logo'; end if;
    if logo !~ '^(https://[A-Za-z0-9._~:/?#\[\]@!$&''()*+,;=%-]+|/|assets/)' then
      raise exception 'invalid appearance logo';
    end if;
  end if;

  heading := nullif(btrim(coalesce(src->>'heading', '')), '');
  if heading is not null and length(heading) > 200 then
    raise exception 'invalid appearance heading';
  end if;

  welcome := nullif(btrim(coalesce(src->>'welcome_message', '')), '');
  if welcome is not null and length(welcome) > 2000 then
    raise exception 'invalid appearance welcome';
  end if;

  accent := nullif(btrim(coalesce(src->>'accent_color', '')), '');
  if accent is not null then
    accent := upper(accent);
    if accent !~ '^#[0-9A-F]{6}$' then raise exception 'invalid appearance accent'; end if;
  end if;

  theme := lower(nullif(btrim(coalesce(src->>'theme', '')), ''));
  if theme is null then
    theme := 'dark';
  elsif theme not in ('light', 'dark') then
    raise exception 'invalid appearance theme';
  end if;

  button := nullif(btrim(coalesce(src->>'button_label', '')), '');
  if button is not null and length(button) > 80 then
    raise exception 'invalid appearance button';
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'version', 1,
    'logo_path', logo,
    'heading', heading,
    'welcome_message', welcome,
    'accent_color', accent,
    'theme', theme,
    'button_label', button
  ));
end;
$fn$;

create or replace function public.booking_appearance_defaults(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $fn$
declare
  cfg public.organization_settings;
  profile public.business_profiles;
  logo text;
  accent text;
  heading text;
  welcome text;
begin
  select * into cfg from public.organization_settings where organization_id = p_organization_id;
  if not found then
    raise exception 'booking setup is not available';
  end if;
  select * into profile from public.business_profiles where organization_id = p_organization_id;

  logo := cfg.logo_path;
  if logo is null and profile.logo_asset_id is not null then
    select a.storage_path into logo
    from public.website_assets a
    where a.id = profile.logo_asset_id
      and a.organization_id = p_organization_id
      and a.kind = 'logo';
  end if;
  if logo is null then
    select a.storage_path into logo
    from public.website_assets a
    where a.organization_id = p_organization_id
      and a.kind = 'logo'
    order by a.created_at desc
    limit 1;
  end if;

  accent := coalesce(cfg.brand_accent, cfg.brand_primary, profile.brand_primary, profile.brand_secondary, '#2283B8');
  heading := coalesce(nullif(btrim(cfg.business_name), ''), nullif(btrim(profile.public_name), ''), 'Book an appointment');
  welcome := cfg.booking_intro;

  return public.booking_normalize_appearance(jsonb_build_object(
    'logo_path', logo,
    'heading', heading,
    'welcome_message', welcome,
    'accent_color', accent,
    'theme', 'dark',
    'button_label', 'Book appointment'
  ));
end;
$fn$;

create or replace function public.booking_appearance_get(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $fn$
declare
  cfg public.organization_settings;
  defaults jsonb;
  logos jsonb;
begin
  if p_organization_id is null or not public.crm_active_member(p_organization_id) then
    raise exception 'unauthorized';
  end if;
  select * into cfg from public.organization_settings where organization_id = p_organization_id;
  if not found then
    raise exception 'booking setup is not available';
  end if;
  defaults := public.booking_appearance_defaults(p_organization_id);
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'storage_path', a.storage_path,
    'alt_text', a.alt_text
  ) order by a.created_at desc), '[]'::jsonb)
  into logos
  from public.website_assets a
  where a.organization_id = p_organization_id
    and a.kind = 'logo';
  return jsonb_build_object(
    'draft', coalesce(cfg.booking_appearance_draft, defaults),
    'published', cfg.booking_appearance_published,
    'defaults', defaults,
    'updated_at', cfg.booking_appearance_updated_at,
    'logos', logos
  );
end;
$fn$;

create or replace function public.booking_appearance_save_draft(p_organization_id uuid, p_appearance jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
declare
  normalized jsonb;
  cfg public.organization_settings;
begin
  if p_organization_id is null or not public.crm_active_member(p_organization_id) then
    raise exception 'unauthorized';
  end if;
  normalized := public.booking_normalize_appearance(p_appearance);
  update public.organization_settings
    set booking_appearance_draft = normalized,
        booking_appearance_updated_at = now(),
        updated_at = now()
    where organization_id = p_organization_id
    returning * into cfg;
  if not found then
    raise exception 'booking setup is not available';
  end if;
  return jsonb_build_object(
    'draft', cfg.booking_appearance_draft,
    'published', cfg.booking_appearance_published,
    'updated_at', cfg.booking_appearance_updated_at
  );
end;
$fn$;

create or replace function public.booking_appearance_publish(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
declare
  cfg public.organization_settings;
  draft jsonb;
begin
  if p_organization_id is null or not public.crm_active_member(p_organization_id) then
    raise exception 'unauthorized';
  end if;
  select * into cfg from public.organization_settings where organization_id = p_organization_id for update;
  if not found then
    raise exception 'booking setup is not available';
  end if;
  draft := coalesce(cfg.booking_appearance_draft, public.booking_appearance_defaults(p_organization_id));
  draft := public.booking_normalize_appearance(draft);
  update public.organization_settings
    set booking_appearance_draft = draft,
        booking_appearance_published = draft,
        booking_appearance_updated_at = now(),
        logo_path = coalesce(draft->>'logo_path', logo_path),
        updated_at = now()
    where organization_id = p_organization_id
    returning * into cfg;
  return jsonb_build_object(
    'draft', cfg.booking_appearance_draft,
    'published', cfg.booking_appearance_published,
    'updated_at', cfg.booking_appearance_updated_at
  );
end;
$fn$;

create or replace function public.booking_appearance_reset(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
declare
  defaults jsonb;
  cfg public.organization_settings;
begin
  if p_organization_id is null or not public.crm_active_member(p_organization_id) then
    raise exception 'unauthorized';
  end if;
  defaults := public.booking_appearance_defaults(p_organization_id);
  update public.organization_settings
    set booking_appearance_draft = defaults,
        booking_appearance_updated_at = now(),
        updated_at = now()
    where organization_id = p_organization_id
    returning * into cfg;
  if not found then
    raise exception 'booking setup is not available';
  end if;
  return jsonb_build_object(
    'draft', cfg.booking_appearance_draft,
    'published', cfg.booking_appearance_published,
    'defaults', defaults,
    'updated_at', cfg.booking_appearance_updated_at
  );
end;
$fn$;

create or replace function public.booking_public_page(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $fn$
declare
  org_id uuid;
  cfg public.organization_settings;
  service_rows jsonb;
  appearance jsonb;
  heading text;
  welcome text;
  accent text;
  primary_color text;
  theme text;
  button text;
  logo text;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' or length(p_slug) > 63 then
    return null;
  end if;
  select o.id into org_id
  from public.organizations o
  join public.organization_settings page on page.organization_id = o.id
  where o.slug = p_slug
    and o.status = 'active'
    and page.booking_published;
  if not found then
    return null;
  end if;
  select * into cfg from public.organization_settings where organization_id = org_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'name', s.name,
    'description', s.description,
    'duration_minutes', s.duration_minutes
  ) order by s.name), '[]'::jsonb)
  into service_rows
  from public.services s
  where s.organization_id = org_id
    and s.active;

  appearance := cfg.booking_appearance_published;
  if appearance is not null then
    appearance := public.booking_normalize_appearance(appearance);
  end if;

  heading := coalesce(appearance->>'heading', cfg.business_name);
  welcome := coalesce(appearance->>'welcome_message', cfg.booking_intro);
  accent := coalesce(appearance->>'accent_color', cfg.brand_accent, cfg.brand_primary);
  primary_color := coalesce(appearance->>'accent_color', cfg.brand_primary, cfg.brand_accent);
  theme := coalesce(appearance->>'theme', 'dark');
  button := coalesce(appearance->>'button_label', 'Book appointment');
  logo := coalesce(appearance->>'logo_path', cfg.logo_path);

  return jsonb_build_object(
    'slug', p_slug,
    'business_name', heading,
    'phone', cfg.phone,
    'email', cfg.email,
    'location', cfg.location,
    'brand_primary', primary_color,
    'brand_accent', accent,
    'policies', cfg.policies,
    'booking_intro', welcome,
    'timezone', cfg.timezone,
    'services', service_rows,
    'logo_path', logo,
    'theme', theme,
    'button_label', button,
    'heading', heading,
    'welcome_message', welcome
  );
end;
$fn$;

grant create on schema public to service_role;
alter function public.booking_normalize_appearance(jsonb) owner to service_role;
alter function public.booking_appearance_defaults(uuid) owner to service_role;
alter function public.booking_appearance_get(uuid) owner to service_role;
alter function public.booking_appearance_save_draft(uuid, jsonb) owner to service_role;
alter function public.booking_appearance_publish(uuid) owner to service_role;
alter function public.booking_appearance_reset(uuid) owner to service_role;
alter function public.booking_public_page(text) owner to service_role;
revoke create on schema public from service_role;

revoke all on function public.booking_normalize_appearance(jsonb) from public, anon, authenticated;
revoke all on function public.booking_appearance_defaults(uuid) from public, anon, authenticated;
revoke all on function public.booking_appearance_get(uuid) from public, anon, authenticated;
revoke all on function public.booking_appearance_save_draft(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.booking_appearance_publish(uuid) from public, anon, authenticated;
revoke all on function public.booking_appearance_reset(uuid) from public, anon, authenticated;

grant execute on function public.booking_normalize_appearance(jsonb) to service_role;
grant execute on function public.booking_appearance_defaults(uuid) to authenticated, service_role;
grant execute on function public.booking_appearance_get(uuid) to authenticated, service_role;
grant execute on function public.booking_appearance_save_draft(uuid, jsonb) to authenticated, service_role;
grant execute on function public.booking_appearance_publish(uuid) to authenticated, service_role;
grant execute on function public.booking_appearance_reset(uuid) to authenticated, service_role;
grant execute on function public.booking_public_page(text) to anon, authenticated, service_role;
