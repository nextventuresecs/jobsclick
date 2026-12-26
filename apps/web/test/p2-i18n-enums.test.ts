import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import en from '../messages/en.json';
import hi from '../messages/hi.json';

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('P2 i18n parity & enum localization (#10, #16)', () => {
  it('maintains exact recursive key parity between en.json and hi.json', () => {
    const enKeys = collectKeys(en);
    const hiKeys = collectKeys(hi);
    expect(hiKeys).toEqual(enKeys);
  });

  it('#10 defines Categories.white, blue, grey, open in both EN and HI', () => {
    const required = ['white', 'blue', 'grey', 'open'] as const;
    for (const key of required) {
      expect((en.Categories as Record<string, string>)[key]).toBeTruthy();
      expect((hi.Categories as Record<string, string>)[key]).toBeTruthy();
    }
  });

  it('#16 normalizes both Title-case and snake_case employment and experience enums', async () => {
    const {
      getEmploymentTypeKey,
      getExperienceLevelKey,
      formatFallbackEnumLabel,
    } = await import('../src/lib/job-enum-labels.js');

    expect(getEmploymentTypeKey('Full-time')).toBe('fullTime');
    expect(getEmploymentTypeKey('full_time')).toBe('fullTime');
    expect(getEmploymentTypeKey('Part-time')).toBe('partTime');
    expect(getEmploymentTypeKey('part_time')).toBe('partTime');
    expect(getEmploymentTypeKey('Contract')).toBe('contract');
    expect(getEmploymentTypeKey('contract')).toBe('contract');
    expect(getEmploymentTypeKey('Apprenticeship')).toBe('apprenticeship');
    expect(getEmploymentTypeKey('apprenticeship')).toBe('apprenticeship');
    expect(getEmploymentTypeKey('Shift-based')).toBe('shiftBased');
    expect(getEmploymentTypeKey('shift_based')).toBe('shiftBased');
    expect(getEmploymentTypeKey('unknown_custom')).toBeNull();

    expect(getExperienceLevelKey('Fresher')).toBe('fresher');
    expect(getExperienceLevelKey('fresher')).toBe('fresher');
    expect(getExperienceLevelKey('1-2 Years')).toBe('oneToTwoYears');
    expect(getExperienceLevelKey('1_2_years')).toBe('oneToTwoYears');
    expect(getExperienceLevelKey('3-5 Years')).toBe('threeToFiveYears');
    expect(getExperienceLevelKey('3_5_years')).toBe('threeToFiveYears');
    expect(getExperienceLevelKey('5+ Years')).toBe('fivePlusYears');
    expect(getExperienceLevelKey('5_plus_years')).toBe('fivePlusYears');
    expect(getExperienceLevelKey('custom_exp')).toBeNull();

    expect(formatFallbackEnumLabel('private_limited')).toBe('Private Limited');
    expect(formatFallbackEnumLabel('full_time')).toBe('Full Time');
  });

  it('#16 removes hardcoded English channel labels from MsmeBroadcastConsole', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/workspaces/admin/MsmeBroadcastConsole.tsx'),
      'utf8',
    );
    expect(src).not.toContain('Email (Recommended • ₹0)');
    expect(src).not.toContain('SMS (DLT Required)');
    expect((en as unknown as { MsmeBroadcast: Record<string, string> }).MsmeBroadcast.channelEmail).toBeTruthy();
    expect((hi as unknown as { MsmeBroadcast: Record<string, string> }).MsmeBroadcast.channelEmail).toBeTruthy();
    expect((en as unknown as { MsmeBroadcast: Record<string, string> }).MsmeBroadcast.channelSms).toBeTruthy();
    expect((hi as unknown as { MsmeBroadcast: Record<string, string> }).MsmeBroadcast.channelSms).toBeTruthy();
  });
});
