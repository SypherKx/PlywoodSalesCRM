import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import {
  detectSheetAnomalies,
  EXPECTED_SNAPSHOT_2026_12_02,
  runTwoStepReconciliation,
} from '@/lib/import/reconcile';
import { getIstToday } from '@/lib/dates';

function parseSimpleCsv(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? '';
    });
    return obj;
  });
}

export async function GET() {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active || actor.role !== 'owner') {
    return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
  }

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    return NextResponse.json({
      batches: store.import_batches,
      issues: store.data_issues,
      expected_snapshot: EXPECTED_SNAPSHOT_2026_12_02,
    });
  }

  return NextResponse.json({ batches: [], issues: [], expected_snapshot: EXPECTED_SNAPSHOT_2026_12_02 });
}

export async function POST(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active || actor.role !== 'owner') {
    return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
  }

  let body: { action?: string; tab_name?: string; filename?: string; csv_text?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (body.action === 'reconcile_preview') {
    const snapshot = runTwoStepReconciliation({
      ...EXPECTED_SNAPSHOT_2026_12_02,
      remarkUpdates: [
        { site_code: 'SITE-0009', old_status: 'Needs Planning', new_date: '2026-12-08', source_remark: 'Date in remarks' },
        { site_code: 'SITE-0011', old_status: 'Needs Planning', new_date: '2026-12-10', source_remark: 'Date in remarks' },
        { site_code: 'SITE-0015', old_status: 'Overdue', new_date: '2026-12-12', source_remark: 'Date in remarks' },
      ],
    });
    return NextResponse.json({ snapshot });
  }

  const rows = parseSimpleCsv(body.csv_text ?? '');
  const tabName = body.tab_name ?? 'sites';
  const anomalies = detectSheetAnomalies(rows, tabName);

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const batchId = crypto.randomUUID();
    const batch = {
      id: batchId,
      filename: body.filename ?? `${tabName}.csv`,
      tab_name: tabName,
      status: (body.action === 'apply' ? 'applied' : 'dry_run') as 'dry_run' | 'applied',
      summary: { rows_parsed: rows.length, issues_flagged: anomalies.length },
      created_at: new Date().toISOString(),
    };
    store.import_batches.unshift(batch);

    if (body.action === 'apply') {
      for (const issue of anomalies) {
        store.data_issues.unshift({
          id: crypto.randomUUID(),
          import_batch_id: batchId,
          entity_type: issue.entity_type,
          external_ref: issue.external_ref,
          severity: issue.severity,
          code: issue.code,
          message: issue.message,
          is_resolved: false,
        });
      }
      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: getIstToday(),
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'import_batch',
        entity_id: batchId,
        salesman_id: null,
        action: 'apply_csv_import',
        remarks: `${batch.filename}: ${rows.length} rows, ${anomalies.length} issues flagged`,
        source: 'import',
      });
    }

    return NextResponse.json({ batch, anomalies, rows_count: rows.length });
  }

  return NextResponse.json({ anomalies, rows_count: rows.length });
}
