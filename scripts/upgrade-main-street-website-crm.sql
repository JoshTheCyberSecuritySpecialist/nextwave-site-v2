-- Upgrade Main Street Tattoos (or matching org) from booking-only to website-crm.
-- Run in Supabase SQL editor on project teuebkyqqoygvluxggfa while signed in as a project owner.
-- Review the SELECT first; adjust the WHERE if more than one row matches.

-- 1) Confirm target org
select o.id, o.slug, o.name, o.package_id, e.website_enabled, e.max_pages, e.max_generation_runs
from public.organizations o
join public.organization_entitlements e on e.organization_id = o.id
where o.name ilike '%main street%tattoo%'
   or o.name ilike '%tattoo%'
   or o.slug ilike '%tattoo%';

-- 2) Upgrade organizations.package_id
with target as (
  select id
  from public.organizations
  where name ilike '%main street%tattoo%'
  order by created_at asc
  limit 1
)
update public.organizations o
set package_id = 'website-crm'
from target t
where o.id = t.id;

-- 3) Upgrade entitlements to the website-crm shape (constraint-safe)
with target as (
  select id
  from public.organizations
  where name ilike '%main street%tattoo%'
  order by created_at asc
  limit 1
)
update public.organization_entitlements e
set
  package_id = 'website-crm',
  max_users = 2,
  max_calendars = 1,
  max_services = 10,
  max_customers = 1000,
  max_locations = 1,
  max_inbound_addresses = 1,
  email_cap = 1000,
  crm_enabled = true,
  tasks_enabled = true,
  messages_enabled = true,
  csv_export_enabled = true,
  website_enabled = true,
  max_pages = 5,
  max_generation_runs = 20
from target t
where e.organization_id = t.id;

-- 4) Ensure websites row exists for generate/publish
insert into public.websites (organization_id, slug, status)
select o.id, o.slug, 'draft'
from public.organizations o
where o.name ilike '%main street%tattoo%'
  and not exists (
    select 1 from public.websites w where w.organization_id = o.id
  );

-- 5) Verify
select o.id, o.slug, o.name, o.package_id, e.website_enabled, e.max_pages, e.max_generation_runs, w.id as website_id, w.status as website_status
from public.organizations o
join public.organization_entitlements e on e.organization_id = o.id
left join public.websites w on w.organization_id = o.id
where o.name ilike '%main street%tattoo%';
