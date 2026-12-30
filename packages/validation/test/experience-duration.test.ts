import { describe, expect, it } from 'vitest';
import {
  calculateRoleDuration,
  calculateTotalExperience,
  formatDurationWithTranslator,
  getIstMonthIndex,
  parseMonthIndex,
} from '../src/experience-duration';

const enFormat = {
  year: (count: number) => (count === 1 ? '1 yr' : `${count} yrs`),
  month: (count: number) => (count === 1 ? '1 mo' : `${count} mos`),
};

describe('experience-duration', () => {
  it('parses YYYY-MM and YYYY-MM-DD and rejects bare YYYY and invalid months', () => {
    expect(parseMonthIndex('2024-05')).toBe(2024 * 12 + 4);
    expect(parseMonthIndex('2024-05-19')).toBe(2024 * 12 + 4);
    expect(parseMonthIndex('2024')).toBeNull();
    expect(parseMonthIndex('2024-00')).toBeNull();
    expect(parseMonthIndex('2024-13')).toBeNull();
    expect(parseMonthIndex('')).toBeNull();
    expect(parseMonthIndex(null)).toBeNull();
    expect(parseMonthIndex('not-a-date')).toBeNull();
  });

  it('uses Asia/Kolkata (IST) month boundary so UTC late-night matches IST next month', () => {
    // 2025-01-31 20:00 UTC === 2025-02-01 01:30 IST
    const istFeb1 = new Date('2025-01-31T20:00:00.000Z');
    expect(getIstMonthIndex(istFeb1)).toBe(2025 * 12 + 1); // Feb 2025

    const role = calculateRoleDuration(
      { startDate: '2025-01', isCurrent: true },
      istFeb1,
    );
    expect(role).toEqual({ totalMonths: 2, years: 0, months: 2 });
  });

  it('counts single month inclusively and matches 6 + 7 = 13 mos (1 yr 1 mo)', () => {
    const now = new Date('2026-12-30T12:00:00.000Z');
    expect(calculateRoleDuration({ startDate: '2024-12', endDate: '2024-12' }, now)).toEqual({
      totalMonths: 1,
      years: 0,
      months: 1,
    });

    const experiences = [
      { startDate: '2024-12', endDate: '2025-05', isCurrent: false },
      { startDate: '2024-05', endDate: '2024-11', isCurrent: false },
    ];
    expect(calculateRoleDuration(experiences[0]!, now)?.totalMonths).toBe(6);
    expect(calculateRoleDuration(experiences[1]!, now)?.totalMonths).toBe(7);

    const total = calculateTotalExperience(experiences, now);
    expect(total).toEqual({ totalMonths: 13, years: 1, months: 1 });
    expect(formatDurationWithTranslator(total, enFormat)).toBe('1 yr 1 mo');
  });

  it('merges overlapping months so two roles sharing one month give sum - 1', () => {
    const now = new Date('2026-12-30T12:00:00.000Z');
    const a = { startDate: '2024-01', endDate: '2024-06', isCurrent: false }; // 6 mos
    const b = { startDate: '2024-06', endDate: '2024-12', isCurrent: false }; // 7 mos (shares Jun 2024)

    const sumOfRows =
      (calculateRoleDuration(a, now)?.totalMonths ?? 0) +
      (calculateRoleDuration(b, now)?.totalMonths ?? 0);
    expect(sumOfRows).toBe(13);

    const total = calculateTotalExperience([a, b], now);
    expect(total).toEqual({ totalMonths: 12, years: 1, months: 0 });
    expect(formatDurationWithTranslator(total, enFormat)).toBe('1 yr');
  });

  it('clamps future endDate to current IST month', () => {
    const now = new Date('2026-12-15T12:00:00.000Z'); // Dec 2026
    const role = calculateRoleDuration(
      { startDate: '2026-10', endDate: '2030-01', isCurrent: false },
      now,
    );
    expect(role).toEqual({ totalMonths: 3, years: 0, months: 3 }); // Oct, Nov, Dec 2026
  });

  it('lets isCurrent win over stale endDate', () => {
    const now = new Date('2026-12-15T12:00:00.000Z'); // Dec 2026
    const role = calculateRoleDuration(
      { startDate: '2026-01', endDate: '2026-03', isCurrent: true },
      now,
    );
    expect(role).toEqual({ totalMonths: 12, years: 1, months: 0 });
  });

  it('returns null when isCurrent is false with missing endDate, future startDate, or inverted dates', () => {
    const now = new Date('2026-12-15T12:00:00.000Z');
    expect(calculateRoleDuration({ startDate: '2024-01', endDate: '', isCurrent: false }, now)).toBeNull();
    expect(calculateRoleDuration({ startDate: '2024-01', isCurrent: false }, now)).toBeNull();
    expect(calculateRoleDuration({ startDate: '2027-01', endDate: '2027-05', isCurrent: false }, now)).toBeNull();
    expect(calculateRoleDuration({ startDate: '2025-05', endDate: '2025-01', isCurrent: false }, now)).toBeNull();
    expect(calculateTotalExperience([], now)).toBeNull();
    expect(calculateTotalExperience(null, now)).toBeNull();
  });

  it('formats exact years, months-only, mixed, and empty cleanly', () => {
    expect(formatDurationWithTranslator({ totalMonths: 24, years: 2, months: 0 }, enFormat)).toBe('2 yrs');
    expect(formatDurationWithTranslator({ totalMonths: 6, years: 0, months: 6 }, enFormat)).toBe('6 mos');
    expect(formatDurationWithTranslator({ totalMonths: 13, years: 1, months: 1 }, enFormat)).toBe('1 yr 1 mo');
    expect(formatDurationWithTranslator(null, enFormat)).toBe('');
  });
});
