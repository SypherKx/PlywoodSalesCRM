import { describe, expect, it } from 'vitest';
import { getIstToday, isSundayIso, nextWorkingDayIso } from '@/lib/dates';
import { createUserSchema, phone10Schema } from '@/lib/validation/auth';

describe('IST dates and working-day rules', () => {
  it('computes IST date across UTC midnight boundary', () => {
    // 2026-12-02 20:00:00 UTC is 2026-12-03 01:30:00 IST
    const utcDate = new Date('2026-12-02T20:00:00Z');
    expect(getIstToday(utcDate)).toBe('2026-12-03');
  });

  it('detects Sunday and skips Sunday + holidays/leaves for auto next working day', () => {
    // 2026-12-06 is a Sunday
    expect(isSundayIso('2026-12-06')).toBe(true);
    expect(isSundayIso('2026-12-07')).toBe(false);

    const holidays = new Set(['2026-12-07']);
    const leaves = new Set(['2026-12-08']);
    expect(nextWorkingDayIso('2026-12-06', holidays, leaves)).toBe('2026-12-09');
  });
});

describe('Auth & phone validation', () => {
  it('accepts valid 10-digit Indian phone numbers and rejects 11-digit or non-numeric', () => {
    expect(phone10Schema.safeParse('9876543210').success).toBe(true);
    expect(phone10Schema.safeParse('98765432101').success).toBe(false);
    expect(phone10Schema.safeParse('98765abc10').success).toBe(false);
  });

  it('enforces createUserSchema defaults (fuel_enabled = false)', () => {
    const parsed = createUserSchema.parse({
      full_name: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      password: 'Password123!',
      role: 'salesman',
    });
    expect(parsed.fuel_enabled).toBe(false);
  });
});
