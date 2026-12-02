export interface DataIssueFlag {
  external_ref: string;
  entity_type: string;
  severity: 'warning' | 'error';
  code: string;
  message: string;
  raw_value?: string;
}

export interface ReconciliationSnapshot {
  as_of_date: string;
  step1_auto_dates: {
    active_sites: number;
    overdue: number;
    needs_planning: number;
    upcoming: number;
    architects: number;
    reported_orders: number;
    valid_fuel_history_inr: number;
    paid_since_june_inr: number;
    fuel_due_inr: number;
    mismatches: string[];
  };
  step2_remarks_dates_applied: {
    updated_sites: Array<{ site_code: string; old_status: string; new_date: string; source_remark: string }>;
    overdue_after: number;
    needs_planning_after: number;
    upcoming_after: number;
  };
}

export const EXPECTED_SNAPSHOT_2026_12_02 = {
  active_sites: 11,
  overdue: 5,
  needs_planning: 5,
  upcoming: 1,
  architects: 7,
  reported_orders: 0,
  valid_fuel_history_inr: 29710,
  paid_since_june_inr: 18349,
  fuel_due_inr: 1005,
} as const;

export function sanitizePhoneForImport(raw: string | null | undefined): {
  phone: string | null;
  isValid: boolean;
  raw: string | null;
} {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { phone: null, isValid: true, raw: null };
  const digits = trimmed.replace(/\s+/g, '');
  if (/^[0-9]{10}$/.test(digits) && !/^0+$/.test(digits) && !/^9{10}$/.test(digits)) {
    return { phone: digits, isValid: true, raw: trimmed };
  }
  return { phone: null, isValid: false, raw: trimmed };
}

export function detectSheetAnomalies(rows: Array<Record<string, string>>, tabName: string): DataIssueFlag[] {
  const issues: DataIssueFlag[] = [];

  for (const row of rows) {
    const ref = row.site_code || row.Site_ID || row.name || row.date || tabName;

    for (const [k, v] of Object.entries(row)) {
      if (typeof v === 'string' && v.includes('#REF!')) {
        issues.push({
          external_ref: ref,
          entity_type: tabName,
          severity: 'error',
          code: 'EXCEL_REF_ERROR',
          message: `Column "${k}" contains #REF! — kept NULL/flagged, never auto-fixed`,
          raw_value: v,
        });
      }
    }

    if (row.carpenter_phone) {
      const check = sanitizePhoneForImport(row.carpenter_phone);
      if (!check.isValid) {
        issues.push({
          external_ref: ref,
          entity_type: 'site_contact',
          severity: 'warning',
          code: 'INVALID_PHONE',
          message: `Invalid carpenter phone (${check.raw}) stored as NULL in main column`,
          raw_value: check.raw ?? undefined,
        });
      }
    }

    if (row.client_phone) {
      const check = sanitizePhoneForImport(row.client_phone);
      if (!check.isValid) {
        issues.push({
          external_ref: ref,
          entity_type: 'site_contact',
          severity: 'warning',
          code: 'INVALID_OR_DUMMY_PHONE',
          message: `Invalid/dummy client phone (${check.raw}) stored as NULL in main column`,
          raw_value: check.raw ?? undefined,
        });
      }
    }

    if (row.construction_stage && row.construction_stage.toUpperCase().includes('CAN SUPPLY PERFECT LEAD')) {
      issues.push({
        external_ref: ref,
        entity_type: 'site',
        severity: 'warning',
        code: 'NON_STAGE_VALUE',
        message: `Construction stage holds non-stage value "${row.construction_stage}"`,
        raw_value: row.construction_stage,
      });
    }

    if (row.remarks && /\b(dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|\d{1,2}\/\d{1,2})\b/i.test(row.remarks)) {
      issues.push({
        external_ref: ref,
        entity_type: 'follow_up',
        severity: 'warning',
        code: 'DATE_ONLY_IN_REMARKS',
        message: `Date mentioned only in remarks ("${row.remarks}") — requires owner approval in Step 2`,
        raw_value: row.remarks,
      });
    }
  }

  return issues;
}

export function runTwoStepReconciliation(params: {
  active_sites: number;
  overdue: number;
  needs_planning: number;
  upcoming: number;
  architects: number;
  reported_orders: number;
  valid_fuel_history_inr: number;
  paid_since_june_inr: number;
  fuel_due_inr: number;
  remarkUpdates?: Array<{ site_code: string; old_status: string; new_date: string; source_remark: string }>;
}): ReconciliationSnapshot {
  const mismatches: string[] = [];
  (Object.keys(EXPECTED_SNAPSHOT_2026_12_02) as Array<keyof typeof EXPECTED_SNAPSHOT_2026_12_02>).forEach((k) => {
    if (params[k] !== EXPECTED_SNAPSHOT_2026_12_02[k]) {
      mismatches.push(`${k}: got ${params[k]}, expected ${EXPECTED_SNAPSHOT_2026_12_02[k]}`);
    }
  });

  const updates = params.remarkUpdates ?? [];
  return {
    as_of_date: '2026-12-02',
    step1_auto_dates: {
      active_sites: params.active_sites,
      overdue: params.overdue,
      needs_planning: params.needs_planning,
      upcoming: params.upcoming,
      architects: params.architects,
      reported_orders: params.reported_orders,
      valid_fuel_history_inr: params.valid_fuel_history_inr,
      paid_since_june_inr: params.paid_since_june_inr,
      fuel_due_inr: params.fuel_due_inr,
      mismatches,
    },
    step2_remarks_dates_applied: {
      updated_sites: updates,
      overdue_after: Math.max(0, params.overdue - updates.filter((u) => u.old_status === 'Overdue').length),
      needs_planning_after: Math.max(
        0,
        params.needs_planning - updates.filter((u) => u.old_status === 'Needs Planning').length
      ),
      upcoming_after: params.upcoming + updates.length,
    },
  };
}
