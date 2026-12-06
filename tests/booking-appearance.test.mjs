import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const orderA = '11111111-1111-4111-8111-111111111111';
const orderB = '22222222-2222-4222-8222-222222222222';
const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const outsider = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const tokenA = 'a'.repeat(64);
const tokenB = 'b'.repeat(64);
const hash = token => createHash('sha256').update(token).digest('hex');
const json = value => typeof value === 'string' ? JSON.parse(value) : value;

const bootstrap = `
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text
);
create or replace function auth.uid()
returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
create or replace function auth.jwt()
returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant select on auth.users to service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.jwt() to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

async function applyMigrations(db) {
  const dir = new URL('../supabase/migrations/', import.meta.url);
  const names = (await readdir(dir)).filter(name => name.endsWith('.sql')).sort();
  for (const name of names) {
    const sql = await readFile(new URL(name, dir), 'utf8');
    try {
      await db.exec(sql);
    } catch (error) {
      throw Error(`${name}: ${error instanceof Error ? error.message : 'migration failed'}`);
    }
  }
  return names;
}

async function useRole(db, role, user) {
  if (user) {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user.id]);
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: user.id, email: user.email })]);
  } else {
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  }
  await db.exec(`set role ${role}`);
}

async function seedWorkspaces(db) {
  await db.query(`insert into auth.users (id, email) values
    ($1, 'owner-a@example.test'),
    ($2, 'owner-b@example.test'),
    ($3, 'outsider@example.test')`, [userA, userB, outsider]);
  await db.query(`insert into service_orders (id, request_id, package_id, amount, currency, email, status) values
    ($1, '10000000-0000-4000-8000-000000000031', 'website-crm', 149900, 'usd', 'owner-a@example.test', 'paid'),
    ($2, '10000000-0000-4000-8000-000000000032', 'booking-only', 79900, 'usd', 'owner-b@example.test', 'paid')`, [orderA, orderB]);
  await db.query(`insert into customer_intakes (order_id, business_name, requirements) values
    ($1, 'Harbor Studio', 'Weekday hours'),
    ($2, 'North Booking', 'Appointments')`, [orderA, orderB]);
  await useRole(db, 'service_role');
  const createdA = (await db.query(`select crm_provision_organization($1::uuid, $2, 'joshua@nextwavedigitalsolution.com') as result`, [orderA, hash(tokenA)])).rows[0].result;
  const createdB = (await db.query(`select crm_provision_organization($1::uuid, $2, 'joshua@nextwavedigitalsolution.com') as result`, [orderB, hash(tokenB)])).rows[0].result;
  await db.query(`select crm_accept_invitation($1::uuid, 'owner-a@example.test', $2)`, [userA, hash(tokenA)]);
  await db.query(`select crm_accept_invitation($1::uuid, 'owner-b@example.test', $2)`, [userB, hash(tokenB)]);
  await db.exec('reset role');
  return {
    orgA: createdA.organization_id,
    orgB: createdB.organization_id,
  };
}

async function publishBookingPage(db, orgId, user, serviceName = 'Consultation') {
  await useRole(db, 'authenticated', user);
  const service = (await db.query(
    `insert into services (organization_id, name, duration_minutes) values ($1, $2, 60) returning id`,
    [orgId, serviceName],
  )).rows[0];
  const calendar = (await db.query(
    `insert into calendars (organization_id, name) values ($1, 'Staff calendar') returning id`,
    [orgId],
  )).rows[0];
  await db.query(
    `insert into weekly_hours (organization_id, calendar_id, weekday, start_minute, end_minute) values ($1, $2, 1, 540, 1020)`,
    [orgId, calendar.id],
  );
  await db.query(`update organization_settings set booking_published = true where organization_id = $1`, [orgId]);
  await db.exec('reset role');
  return service.id;
}

test('appearance helpers keep readable contrast rules in the editor module', async () => {
  const source = await readFile(new URL('../src/lib/booking-appearance.ts', import.meta.url), 'utf8');
  assert.match(source, /luminance > 0\.62/);
  assert.match(source, /Accent color must be a six-digit hex value/);
  assert.ok(source.includes("/^assets\\//i") || source.includes('/^assets\\//i'));
  const chrome = await readFile(new URL('../src/components/booking/BookingPageChrome.tsx', import.meta.url), 'utf8');
  assert.match(chrome, /Preview only/);
  assert.match(chrome, /interactive = true/);
  assert.match(chrome, /headingColor/);
  assert.doesNotMatch(chrome, /dark:/);
  const preview = await readFile(new URL('../src/pages/crm/BookingPreview.tsx', import.meta.url), 'utf8');
  assert.match(preview, /Save draft/);
  assert.match(preview, /Publish appearance/);
  assert.match(preview, /Reset to inherited/);
  assert.match(preview, /interactive=\{false\}/);
  assert.match(preview, /getBookingAppearance\(/);
  const book = await readFile(new URL('../src/pages/Book.tsx', import.meta.url), 'utf8');
  assert.match(book, /BookingPageChrome/);
  assert.match(book, /button_label/);
  assert.match(book, /appointment conflict/);
  assert.match(book, /next\.some\(item => item\.starts_at === current\.starts_at\)/);
  assert.doesNotMatch(book, /dark:text-red/);
});

test('appearance draft stays private until publish and workspaces stay isolated', async () => {
  const db = new PGlite();
  try {
    await db.exec(bootstrap);
    const applied = await applyMigrations(db);
    assert.ok(applied.includes('20261205120000_booking_appearance.sql'));
    assert.ok(applied.includes('20261206140000_booking_appearance_hardening.sql'));

    const { orgA, orgB } = await seedWorkspaces(db);
    const slugA = (await db.query(`select slug from organizations where id = $1`, [orgA])).rows[0].slug;
    const slugB = (await db.query(`select slug from organizations where id = $1`, [orgB])).rows[0].slug;

    await publishBookingPage(db, orgA, { id: userA, email: 'owner-a@example.test' }, 'Harbor consult');
    await publishBookingPage(db, orgB, { id: userB, email: 'owner-b@example.test' }, 'North consult');

    await useRole(db, 'authenticated', { id: outsider, email: 'outsider@example.test' });
    await assert.rejects(
      db.query(`select booking_appearance_get($1::uuid) as result`, [orgA]),
      /unauthorized/,
    );
    await db.exec('reset role');

    await useRole(db, 'anon');
    const before = json((await db.query(`select booking_public_page($1) as result`, [slugA])).rows[0].result);
    assert.equal(before.business_name, 'Harbor Studio');
    assert.equal(before.theme, 'dark');
    assert.equal(before.button_label, 'Book appointment');
    await db.exec('reset role');

    await useRole(db, 'authenticated', { id: userA, email: 'owner-a@example.test' });
    const defaults = json((await db.query(`select booking_appearance_get($1::uuid) as result`, [orgA])).rows[0].result);
    assert.equal(defaults.published, null);
    assert.equal(defaults.draft.heading, 'Harbor Studio');

    await db.query(
      `select booking_appearance_save_draft($1::uuid, $2::jsonb) as result`,
      [orgA, JSON.stringify({
        heading: 'Harbor Draft Heading',
        welcome_message: 'Draft welcome only',
        accent_color: '#FF5500',
        theme: 'light',
        button_label: 'Reserve now',
        logo_path: 'https://cdn.example.test/harbor-logo.png',
      })],
    );
    await db.exec('reset role');

    await useRole(db, 'anon');
    const stillOld = json((await db.query(`select booking_public_page($1) as result`, [slugA])).rows[0].result);
    assert.equal(stillOld.business_name, 'Harbor Studio');
    assert.equal(stillOld.booking_intro, null);
    assert.notEqual(stillOld.button_label, 'Reserve now');
    await db.exec('reset role');

    await useRole(db, 'authenticated', { id: userA, email: 'owner-a@example.test' });
    await db.query(`select booking_appearance_publish($1::uuid) as result`, [orgA]);
    await db.exec('reset role');

    await useRole(db, 'anon');
    const live = json((await db.query(`select booking_public_page($1) as result`, [slugA])).rows[0].result);
    assert.equal(live.business_name, 'Harbor Draft Heading');
    assert.equal(live.heading, 'Harbor Draft Heading');
    assert.equal(live.welcome_message, 'Draft welcome only');
    assert.equal(live.booking_intro, 'Draft welcome only');
    assert.equal(live.brand_accent, '#FF5500');
    assert.equal(live.theme, 'light');
    assert.equal(live.button_label, 'Reserve now');
    assert.equal(live.logo_path, 'https://cdn.example.test/harbor-logo.png');

    const other = json((await db.query(`select booking_public_page($1) as result`, [slugB])).rows[0].result);
    assert.equal(other.business_name, 'North Booking');
    assert.equal(other.button_label, 'Book appointment');
    assert.notEqual(other.brand_accent, '#FF5500');
    await db.exec('reset role');

    await useRole(db, 'authenticated', { id: userA, email: 'owner-a@example.test' });
    await db.query(
      `select booking_appearance_save_draft($1::uuid, $2::jsonb)`,
      [orgA, JSON.stringify({ heading: 'Unpublished edit', theme: 'dark', accent_color: '#00AA88', button_label: 'Hold' })],
    );
    const reset = json((await db.query(`select booking_appearance_reset($1::uuid) as result`, [orgA])).rows[0].result);
    assert.equal(reset.draft.heading, 'Harbor Studio');
    assert.equal(reset.published.heading, 'Harbor Draft Heading');
    await db.exec('reset role');

    await useRole(db, 'anon');
    const afterResetDraft = json((await db.query(`select booking_public_page($1) as result`, [slugA])).rows[0].result);
    assert.equal(afterResetDraft.business_name, 'Harbor Draft Heading');
    await db.exec('reset role');

    await useRole(db, 'authenticated', { id: userA, email: 'owner-a@example.test' });
    await assert.rejects(
      db.query(
        `select booking_appearance_save_draft($1::uuid, $2::jsonb)`,
        [orgA, JSON.stringify({ accent_color: 'not-a-color', theme: 'dark' })],
      ),
      /invalid appearance accent/,
    );
    await assert.rejects(
      db.query(
        `select booking_appearance_save_draft($1::uuid, $2::jsonb)`,
        [orgA, JSON.stringify({ logo_path: 'org-a/private-logo.png', theme: 'dark', accent_color: '#112233' })],
      ),
      /invalid appearance logo/,
    );
    const normalizedLogo = json((await db.query(
      `select booking_appearance_save_draft($1::uuid, $2::jsonb) as result`,
      [orgA, JSON.stringify({ logo_path: 'assets/public-logo.png', theme: 'dark', accent_color: '#112233', heading: 'Harbor' })],
    )).rows[0].result);
    assert.equal(normalizedLogo.draft.logo_path, '/assets/public-logo.png');

    await useRole(db, 'authenticated', { id: userB, email: 'owner-b@example.test' });
    await assert.rejects(
      db.query(`select booking_appearance_get($1::uuid)`, [orgA]),
      /unauthorized/,
    );
    await assert.rejects(
      db.query(`select booking_appearance_defaults($1::uuid)`, [orgA]),
      /unauthorized/,
    );
    await db.exec('reset role');
  } finally {
    await db.close();
  }
});

test('uncustomized booking pages keep legacy defaults after migration', async () => {
  const db = new PGlite();
  try {
    await db.exec(bootstrap);
    await applyMigrations(db);
    const { orgA } = await seedWorkspaces(db);
    const slugA = (await db.query(`select slug from organizations where id = $1`, [orgA])).rows[0].slug;
    await useRole(db, 'authenticated', { id: userA, email: 'owner-a@example.test' });
    await db.query(`update organization_settings
      set brand_primary = '#112233', brand_accent = '#445566', booking_intro = 'Legacy welcome'
      where organization_id = $1`, [orgA]);
    await db.exec('reset role');
    await publishBookingPage(db, orgA, { id: userA, email: 'owner-a@example.test' });

    await useRole(db, 'anon');
    const page = json((await db.query(`select booking_public_page($1) as result`, [slugA])).rows[0].result);
    assert.equal(page.business_name, 'Harbor Studio');
    assert.equal(page.booking_intro, 'Legacy welcome');
    assert.equal(page.brand_primary, '#112233');
    assert.equal(page.brand_accent, '#445566');
    assert.equal(page.theme, 'dark');
    assert.equal(page.button_label, 'Book appointment');
    assert.equal(page.logo_path, null);
    await db.exec('reset role');
  } finally {
    await db.close();
  }
});
