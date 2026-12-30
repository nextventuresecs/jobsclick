import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  calculateRoleDuration,
  calculateTotalExperience,
  formatDurationWithTranslator,
} from '@indian-job-portal/validation';

describe('Public portfolio /p/[handle] experience duration integration', () => {
  const pagePath = fileURLToPath(
    new URL('../src/app/p/[handle]/page.tsx', import.meta.url),
  );

  it('wires calculateRoleDuration and calculateTotalExperience with SeekerWorkspace ICU keys', () => {
    const source = fs.readFileSync(pagePath, 'utf8');
    expect(source).toContain("getTranslations('SeekerWorkspace')");
    expect(source).toContain('calculateTotalExperience(profile.experiences)');
    expect(source).toContain('calculateRoleDuration(exp)');
    expect(source).toContain('formatDurationWithTranslator');
    expect(source).toContain("t('durationYears', { count })");
    expect(source).toContain("t('durationMonths', { count })");
    expect(source).toContain("t('experienceTotalSuffix', { duration: totalExpText })");
  });

  it('computes matching duration for real profile example (2024-12..2025-05 and 2024-05..2024-11)', () => {
    const now = new Date('2026-12-30T12:00:00.000Z');
    const experiences = [
      { startDate: '2024-12', endDate: '2025-05', isCurrent: false },
      { startDate: '2024-05', endDate: '2024-11', isCurrent: false },
    ];
    const fmt = {
      year: (count: number) => (count === 1 ? '1 yr' : `${count} yrs`),
      month: (count: number) => (count === 1 ? '1 mo' : `${count} mos`),
    };
    expect(formatDurationWithTranslator(calculateRoleDuration(experiences[0]!, now), fmt)).toBe('6 mos');
    expect(formatDurationWithTranslator(calculateRoleDuration(experiences[1]!, now), fmt)).toBe('7 mos');
    expect(formatDurationWithTranslator(calculateTotalExperience(experiences, now), fmt)).toBe('1 yr 1 mo');
  });
});
