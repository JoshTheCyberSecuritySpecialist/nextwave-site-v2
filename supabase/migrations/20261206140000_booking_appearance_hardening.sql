-- Harden booking appearance defaults/reset and lock down cross-tenant defaults RPC.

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
    if left(logo, 7) = 'assets/' then
      logo := '/' || logo;
    end if;
    if logo !~ '^(https://[A-Za-z0-9._~:/?#\[\]@!$&''()*+,;=%-]+|/)' then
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
  if p_organization_id is null or not public.crm_active_member(p_organization_id) then
    raise exception 'unauthorized';
  end if;
  select * into cfg from public.organization_settings where organization_id = p_organization_id;
  if not found then
    raise exception 'booking setup is not available';
  end if;
  select * into profile from public.business_profiles where organization_id = p_organization_id;

  logo := cfg.logo_path;
  if logo is not null and logo !~ '^(https://|/)' then
    logo := null;
  end if;
  if logo is null and profile.logo_asset_id is not null then
    select case
      when a.storage_path ~ '^(https://|/)' then a.storage_path
      when left(a.storage_path, 7) = 'assets/' then '/' || a.storage_path
      else null
    end into logo
    from public.website_assets a
    where a.id = profile.logo_asset_id
      and a.organization_id = p_organization_id
      and a.kind = 'logo';
  end if;
  if logo is null then
    select case
      when a.storage_path ~ '^(https://|/)' then a.storage_path
      when left(a.storage_path, 7) = 'assets/' then '/' || a.storage_path
      else null
    end into logo
    from public.website_assets a
    where a.organization_id = p_organization_id
      and a.kind = 'logo'
      and (a.storage_path ~ '^(https://|/)' or left(a.storage_path, 7) = 'assets/')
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
  logos jsonb;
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
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'storage_path', a.storage_path,
    'alt_text', a.alt_text
  ) order by a.created_at desc), '[]'::jsonb)
  into logos
  from public.website_assets a
  where a.organization_id = p_organization_id
    and a.kind = 'logo'
    and (a.storage_path ~ '^(https://|/)' or left(a.storage_path, 7) = 'assets/');
  return jsonb_build_object(
    'draft', cfg.booking_appearance_draft,
    'published', cfg.booking_appearance_published,
    'defaults', defaults,
    'updated_at', cfg.booking_appearance_updated_at,
    'logos', logos
  );
end;
$fn$;

grant create on schema public to service_role;
alter function public.booking_normalize_appearance(jsonb) owner to service_role;
alter function public.booking_appearance_defaults(uuid) owner to service_role;
alter function public.booking_appearance_publish(uuid) owner to service_role;
alter function public.booking_appearance_reset(uuid) owner to service_role;
revoke create on schema public from service_role;

revoke all on function public.booking_appearance_defaults(uuid) from public, anon, authenticated;
grant execute on function public.booking_appearance_defaults(uuid) to authenticated, service_role;
grant execute on function public.booking_appearance_publish(uuid) to authenticated, service_role;
grant execute on function public.booking_appearance_reset(uuid) to authenticated, service_role;
