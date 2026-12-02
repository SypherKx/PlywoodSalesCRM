import { describe, expect, it } from 'vitest';
import {
  computeArchitectHealth,
  computeLeadStage,
  computePlanningStatus,
  evaluateFuelEntry,
} from '@/lib/domain/rules';
import {
  detectSheetAnomalies,
  EXPECTED_SNAPSHOT_2026_12_02,
  runTwoStepReconciliation,
  sanitizePhoneForImport,
} from '@/lib/import/reconcile';

describe('Planning, Milestones & Architect Health rules', () => {
  it('computes Overdue, Due Today, Upcoming, and Needs Planning in IST', () => {
    expect(computePlanningStatus('2026-12-01', '2026-12-02')).toEqual({
      status: 'Overdue',
      daysLate: 1,
    });
    expect(computePlanningStatus('2026-12-02', '2026-12-02')).toEqual({
      status: 'Due Today',
      daysLate: 0,
    });
    expect(computePlanningStatus('2026-12-05', '2026-12-02')).toEqual({
      status: 'Upcoming',
      daysLate: 0,
    });
    expect(computePlanningStatus(null, '2026-12-02')).toEqual({
      status: 'Needs Planning',
      daysLate: 0,
    });
  });

  it('computes Lead Stage and flags "Check steps" when later milestone is ticked without earlier one', () => {
    const res = computeLeadStage({ m1: true, m2: false, m3: true, m4: false, m5: false });
    expect(res.stage).toBe('Needs Collected');
    expect(res.progressPct).toBe(40);
    expect(res.checkSteps).toBe(true);
  });

  it('computes Architect health statuses correctly', () => {
    expect(
      computeArchitectHealth({
        relationshipStatus: 'ACTIVE',
        priority: null,
        lastCompletedVisitDate: null,
        nextVisitDate: null,
        asOfDate: '2026-12-02',
      })
    ).toBe('Needs Setup');

    expect(
      computeArchitectHealth({
        relationshipStatus: 'ACTIVE',
        priority: 'A',
        lastCompletedVisitDate: '2026-11-10',
        nextVisitDate: '2026-11-25',
        asOfDate: '2026-12-02',
      })
    ).toBe('At Risk');

    expect(
      computeArchitectHealth({
        relationshipStatus: 'ACTIVE',
        priority: 'B',
        lastCompletedVisitDate: '2026-11-04',
        nextVisitDate: '2026-12-04',
        asOfDate: '2026-12-02',
        watchDays: 3,
      })
    ).toBe('Watch');
  });
});

describe('Fuel calculation & Import reconciliation', () => {
  it('applies ₹4 before 01 Jul 2026 and ₹5 from 01 Jul 2026, and flags invalid/overlap readings', () => {
    const june = evaluateFuelEntry({
      entryDate: '2026-06-30',
      dayType: 'working',
      startKm: 100,
      endKm: 120,
      previousEndKm: 100,
    });
    expect(june).toEqual({
      ratePerKm: 4,
      kmTotal: 20,
      amountInr: 80,
      hasIssue: false,
      issueReasons: [],
    });

    const julyOverlap = evaluateFuelEntry({
      entryDate: '2026-07-01',
      dayType: 'working',
      startKm: 115,
      endKm: 140,
      previousEndKm: 120,
    });
    expect(julyOverlap.hasIssue).toBe(true);
    expect(julyOverlap.amountInr).toBeNull();
    expect(julyOverlap.issueReasons).toContain('overlap_below_previous_end');
  });

  it('flags Section 12 anomalies without auto-fixing and reconciles 02 Dec 2026 snapshot', () => {
    expect(sanitizePhoneForImport('98765432101').phone).toBeNull();
    const anomalies = detectSheetAnomalies(
      [
        {
          site_code: 'SITE-0001',
          carpenter_phone: '98765432101',
          construction_stage: 'CAN SUPPLY PERFECT LEAD',
          remarks: '#REF! Follow up 11 Dec',
        },
      ],
      'sites'
    );
    expect(anomalies.some((a) => a.code === 'EXCEL_REF_ERROR')).toBe(true);
    expect(anomalies.some((a) => a.code === 'INVALID_PHONE')).toBe(true);
    expect(anomalies.some((a) => a.code === 'NON_STAGE_VALUE')).toBe(true);
    expect(anomalies.some((a) => a.code === 'DATE_ONLY_IN_REMARKS')).toBe(true);

    const recon = runTwoStepReconciliation({
      ...EXPECTED_SNAPSHOT_2026_12_02,
      remarkUpdates: [
        { site_code: 'SITE-0009', old_status: 'Needs Planning', new_date: '2026-12-08', source_remark: '11 Dec' },
      ],
    });
    expect(recon.step1_auto_dates.mismatches).toHaveLength(0);
    expect(recon.step2_remarks_dates_applied.needs_planning_after).toBe(4);
    expect(recon.step2_remarks_dates_applied.upcoming_after).toBe(2);
  });
});
