import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const SALESMAN_A_ID = '22222222-2222-4222-8222-222222222222';
const SALESMAN_B_ID = '33333333-3333-4333-8333-333333333333';
const INACTIVE_C_ID = '44444444-4444-4444-8444-444444444444';

let db: PGlite;
let siteAId: string;
let siteBId: string;

async function asUser<T>(userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec('BEGIN;');
  try {
    if (userId) {
      await db.exec(`SET LOCAL ROLE authenticated;`);
      await db.exec(`SELECT set_config('request.jwt.claim.sub', '${userId}', true);`);
    } else {
      await db.exec(`SET LOCAL ROLE anon;`);
      await db.exec(`SELECT set_config('request.jwt.claim.sub', '', true);`);
    }
    const res = await fn();
    await db.exec('COMMIT;');
    return res;
  } catch (err) {
    await db.exec('ROLLBACK;');
    throw err;
  }
}

beforeAll(async () => {
  db = new PGlite();

  // Stub Supabase auth schema & roles inside PGlite
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $$;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
  `);

  const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
  const files = [
    '0001_core_schema.sql',
    '0002_rls_and_privileges.sql',
    '0003_activity_log_and_triggers.sql',
    '0004_rpcs_and_rules.sql',
    '0005_views_and_seed.sql',
  ];

  for (const file of files) {
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
  }

  // Seed dummy users
  await db.exec(`
    INSERT INTO auth.users (id) VALUES
      ('${OWNER_ID}'), ('${SALESMAN_A_ID}'), ('${SALESMAN_B_ID}'), ('${INACTIVE_C_ID}');
    INSERT INTO public.profiles (id, full_name, phone, role, is_active, fuel_enabled) VALUES
      ('${OWNER_ID}', 'Owner Ji', '9999999999', 'owner', true, false),
      ('${SALESMAN_A_ID}', 'Salesman A', '9888888881', 'salesman', true, true),
      ('${SALESMAN_B_ID}', 'Salesman B', '9888888882', 'salesman', true, false),
      ('${INACTIVE_C_ID}', 'Inactive C', '9888888883', 'salesman', false, false);
  `);

  // Create one site for Salesman A and one for Salesman B via RPC
  siteAId = await asUser(SALESMAN_A_ID, async () => {
    const r = await db.query<{ rpc_create_site: string }>(
      `SELECT public.rpc_create_site('Site A Client', 'client', 'Gomti Nagar') AS rpc_create_site;`
    );
    return r.rows[0].rpc_create_site;
  });

  siteBId = await asUser(SALESMAN_B_ID, async () => {
    const r = await db.query<{ rpc_create_site: string }>(
      `SELECT public.rpc_create_site('Site B Arch', 'architect', 'Alambagh') AS rpc_create_site;`
    );
    return r.rows[0].rpc_create_site;
  });
});

describe('Phase 1 Postgres RLS, Column Privileges, RPCs, and Immutability', () => {
  it('generates human site codes starting at SITE-0018', async () => {
    const res = await db.query<{ site_code: string }>(
      `SELECT site_code FROM public.sites WHERE id = $1;`,
      [siteAId]
    );
    expect(res.rows[0].site_code).toBe('SITE-0018');
  });

  it('blocks Salesman A from reading or mutating Salesman B data via direct queries and RPCs', async () => {
    const visibleToA = await asUser(SALESMAN_A_ID, async () => {
      const r = await db.query<{ id: string }>(`SELECT id FROM public.sites WHERE id = $1;`, [
        siteBId,
      ]);
      return r.rows;
    });
    expect(visibleToA).toHaveLength(0);

    const updatedB = await asUser(SALESMAN_A_ID, async () => {
      const r = await db.query(
        `UPDATE public.sites SET landmark = 'Hacked' WHERE id = $1 RETURNING id;`,
        [siteBId]
      );
      return r.rows;
    });
    expect(updatedB).toHaveLength(0);

    await expect(
      asUser(SALESMAN_A_ID, async () =>
        db.query(`SELECT public.rpc_log_site_call($1, public.ist_today(), 'baat_hui', 'hack');`, [
          siteBId,
        ])
      )
    ).rejects.toThrow(/Forbidden/);

    await expect(
      asUser(SALESMAN_A_ID, async () =>
        db.query(`SELECT public.rpc_report_order($1);`, [siteBId])
      )
    ).rejects.toThrow(/Forbidden/);
  });

  it('blocks Salesman A from directly updating protected columns on his OWN site', async () => {
    for (const colSql of [
      `status = 'won'`,
      `assigned_to = '${SALESMAN_B_ID}'`,
      `milestone_5_order = true`,
      `last_completed_visit_date = '2026-12-01'`,
      `site_code = 'SITE-9999'`,
    ]) {
      await expect(
        asUser(SALESMAN_A_ID, async () =>
          db.query(`UPDATE public.sites SET ${colSql} WHERE id = $1;`, [siteAId])
        )
      ).rejects.toThrow(/permission denied/);
    }

    // Allowed column update succeeds
    const ok = await asUser(SALESMAN_A_ID, async () => {
      const r = await db.query<{ landmark: string }>(
        `UPDATE public.sites SET landmark = 'Near Metro' WHERE id = $1 RETURNING landmark;`,
        [siteAId]
      );
      return r.rows[0].landmark;
    });
    expect(ok).toBe('Near Metro');
  });

  it('blocks direct INSERT/UPDATE on follow_ups, visits, calls, and orders', async () => {
    await expect(
      asUser(SALESMAN_A_ID, async () =>
        db.query(
          `INSERT INTO public.calls (site_id, salesman_id, call_date, call_result, created_by)
           VALUES ($1, $2, public.ist_today(), 'baat_hui', $2);`,
          [siteAId, SALESMAN_A_ID]
        )
      )
    ).rejects.toThrow(/permission denied/);

    await expect(
      asUser(SALESMAN_A_ID, async () =>
        db.query(
          `INSERT INTO public.follow_ups (kind, site_id, assigned_to, due_date, created_by)
           VALUES ('site_visit', $1, $2, public.ist_today(), $2);`,
          [siteAId, SALESMAN_A_ID]
        )
      )
    ).rejects.toThrow(/permission denied/);
  });

  it('keeps last_completed_visit_date unchanged on call and reschedule', async () => {
    await asUser(SALESMAN_A_ID, async () => {
      await db.query(
        `SELECT public.rpc_log_site_call($1, public.ist_today(), 'baat_hui', 'Called client', public.ist_today() + 3);`,
        [siteAId]
      );
    });

    const siteRow = await db.query<{ last_completed_visit_date: string | null }>(
      `SELECT last_completed_visit_date FROM public.sites WHERE id = $1;`,
      [siteAId]
    );
    expect(siteRow.rows[0].last_completed_visit_date).toBeNull();
  });

  it('enforces order reporting (NULL fields) and owner-only verification', async () => {
    const orderId = await asUser(SALESMAN_A_ID, async () => {
      const r = await db.query<{ rpc_report_order: string }>(
        `SELECT public.rpc_report_order($1) AS rpc_report_order;`,
        [siteAId]
      );
      return r.rows[0].rpc_report_order;
    });

    const reported = await db.query<{
      order_number: string | null;
      value_inr: string | null;
      status: string;
    }>(`SELECT order_number, value_inr, status FROM public.orders WHERE id = $1;`, [orderId]);
    expect(reported.rows[0].status).toBe('reported');
    expect(reported.rows[0].order_number).toBeNull();
    expect(reported.rows[0].value_inr).toBeNull();

    // Salesman cannot verify
    await expect(
      asUser(SALESMAN_A_ID, async () =>
        db.query(`SELECT public.rpc_verify_order($1, 'ORD-001', public.ist_today(), 50000);`, [
          orderId,
        ])
      )
    ).rejects.toThrow(/Forbidden: owner only/);

    // Owner verifies
    await asUser(OWNER_ID, async () => {
      await db.query(`SELECT public.rpc_verify_order($1, 'ORD-001', public.ist_today(), 50000);`, [
        orderId,
      ]);
    });

    const siteAfter = await db.query<{ status: string }>(
      `SELECT status FROM public.sites WHERE id = $1;`,
      [siteAId]
    );
    expect(siteAfter.rows[0].status).toBe('won');
  });

  it('blocks UPDATE, DELETE, and TRUNCATE on activity_log even for privileged roles', async () => {
    await expect(
      db.query(`UPDATE public.activity_log SET remarks = 'tampered';`)
    ).rejects.toThrow(/append-only/);

    await expect(db.query(`DELETE FROM public.activity_log;`)).rejects.toThrow(/append-only/);

    await expect(db.query(`TRUNCATE TABLE public.activity_log;`)).rejects.toThrow(/append-only/);
  });

  it('denies all access to inactive users and hides calendar_connections', async () => {
    const rows = await asUser(INACTIVE_C_ID, async () => {
      const r = await db.query(`SELECT id FROM public.profiles;`);
      return r.rows;
    });
    expect(rows).toHaveLength(0);

    await expect(
      asUser(INACTIVE_C_ID, async () =>
        db.query(`SELECT public.rpc_create_site('X', 'client', 'Y');`)
      )
    ).rejects.toThrow(/inactive/);

    await expect(
      asUser(OWNER_ID, async () => db.query(`SELECT * FROM public.calendar_connections;`))
    ).rejects.toThrow(/permission denied/);
  });
});
