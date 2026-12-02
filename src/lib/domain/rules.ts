import { differenceInCalendarDays, parseISO } from 'date-fns';

export type PlanningStatus = 'Overdue' | 'Due Today' | 'Upcoming' | 'Needs Planning';
export type LeadStage =
  | 'New Lead'
  | 'Contacted'
  | 'Site Visited'
  | 'Needs Collected'
  | 'Quotation Shared'
  | 'Order Reported';

export type ArchitectHealth =
  | 'At Risk'
  | 'Watch'
  | 'On Track'
  | 'New'
  | 'Needs Setup'
  | 'PAUSED'
  | 'ARCHIVED';

export function computePlanningStatus(
  dueDate: string | null | undefined,
  asOfDate: string
): { status: PlanningStatus; daysLate: number } {
  if (!dueDate) {
    return { status: 'Needs Planning', daysLate: 0 };
  }
  const diff = differenceInCalendarDays(parseISO(dueDate), parseISO(asOfDate));
  if (diff < 0) {
    return { status: 'Overdue', daysLate: Math.abs(diff) };
  }
  if (diff === 0) {
    return { status: 'Due Today', daysLate: 0 };
  }
  return { status: 'Upcoming', daysLate: 0 };
}

export function computeLeadStage(milestones: {
  m1: boolean;
  m2: boolean;
  m3: boolean;
  m4: boolean;
  m5: boolean;
}): { stage: LeadStage; progressPct: number; checkSteps: boolean } {
  const flags = [milestones.m1, milestones.m2, milestones.m3, milestones.m4, milestones.m5];
  const progressPct = flags.filter(Boolean).length * 20;

  // Check if a later step is ticked without an earlier step
  let seenFalse = false;
  let checkSteps = false;
  for (const f of flags) {
    if (!f) seenFalse = true;
    else if (seenFalse) checkSteps = true;
  }

  let stage: LeadStage = 'New Lead';
  if (milestones.m5) stage = 'Order Reported';
  else if (milestones.m4) stage = 'Quotation Shared';
  else if (milestones.m3) stage = 'Needs Collected';
  else if (milestones.m2) stage = 'Site Visited';
  else if (milestones.m1) stage = 'Contacted';

  return { stage, progressPct, checkSteps };
}

export function getArchitectRepeatDays(priority: 'A' | 'B' | 'C' | null): number | null {
  if (priority === 'A') return 15;
  if (priority === 'B') return 30;
  if (priority === 'C') return 60;
  return null;
}

export function computeArchitectHealth(params: {
  relationshipStatus: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  priority: 'A' | 'B' | 'C' | null;
  lastCompletedVisitDate: string | null;
  nextVisitDate: string | null;
  asOfDate: string;
  watchDays?: number;
}): ArchitectHealth {
  if (params.relationshipStatus !== 'ACTIVE') return params.relationshipStatus;
  if (!params.priority) return 'Needs Setup';
  if (!params.lastCompletedVisitDate && !params.nextVisitDate) return 'New';
  if (!params.nextVisitDate) return 'New';

  const diff = differenceInCalendarDays(parseISO(params.nextVisitDate), parseISO(params.asOfDate));
  if (diff < 0) return 'At Risk';
  if (diff <= (params.watchDays ?? 3)) return 'Watch';
  return 'On Track';
}

export function getFuelRateForDate(entryDate: string): number {
  return entryDate >= '2026-07-01' ? 5 : 4;
}

export function evaluateFuelEntry(params: {
  entryDate: string;
  dayType: 'working' | 'holiday' | 'leave' | 'absent' | 'no_travel';
  startKm: number | null;
  endKm: number | null;
  previousEndKm: number | null;
}): {
  ratePerKm: number;
  kmTotal: number | null;
  amountInr: number | null;
  hasIssue: boolean;
  issueReasons: string[];
} {
  const ratePerKm = getFuelRateForDate(params.entryDate);
  if (params.dayType !== 'working') {
    return {
      ratePerKm,
      kmTotal: 0,
      amountInr: 0,
      hasIssue: false,
      issueReasons: [],
    };
  }

  const issues: string[] = [];
  if (params.startKm === null) issues.push('missing_start');
  if (params.endKm === null) issues.push('missing_end');
  if (params.startKm !== null && params.endKm !== null && params.endKm < params.startKm) {
    issues.push('end_less_than_start');
  }
  if (
    params.previousEndKm !== null &&
    params.startKm !== null &&
    params.startKm < params.previousEndKm
  ) {
    issues.push('overlap_below_previous_end');
  }

  if (issues.length > 0) {
    return {
      ratePerKm,
      kmTotal: null,
      amountInr: null,
      hasIssue: true,
      issueReasons: issues,
    };
  }

  const kmTotal = (params.endKm as number) - (params.startKm as number);
  return {
    ratePerKm,
    kmTotal,
    amountInr: kmTotal * ratePerKm,
    hasIssue: false,
    issueReasons: [],
  };
}
