import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('Header metadata bullet wrapping (P3)', () => {
  it('EmployerHeader binds each bullet inside the following item wrapper', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/workspaces/employer/EmployerHeader.tsx'),
      'utf8',
    );
    expect(src).toContain('ENTERPRISE_SIZE_ADMIN_KEYS');
    expect(src).toContain('OWNERSHIP_TYPE_ADMIN_KEYS');
    expect(src).not.toContain('const SIZE_ADMIN_KEYS =');
    expect(src).not.toContain('const OWNERSHIP_ADMIN_KEYS =');
    expect(src).toMatch(
      /className="inline-flex items-center gap-x-2">\s*\{idx > 0 && <span aria-hidden="true"[^>]*>•<\/span>\}\s*\{item\.content\}/,
    );
  });

  it('InstitutionHeader collects non-empty metadata items and binds bullets inside wrappers', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/workspaces/institution/InstitutionHeader.tsx'),
      'utf8',
    );
    expect(src).toContain('metadataItems');
    expect(src).toMatch(
      /className="inline-flex items-center gap-x-2">\s*\{idx > 0 && <span aria-hidden="true"[^>]*>•<\/span>\}\s*\{item\.content\}/,
    );
    expect(src).not.toContain('</p>}');
  });

  it('AdminWorkspace reuses shared ENTERPRISE_SIZE_ADMIN_KEYS and OWNERSHIP_TYPE_ADMIN_KEYS', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/workspaces/AdminWorkspace.tsx'),
      'utf8',
    );
    expect(src).toContain('ENTERPRISE_SIZE_ADMIN_KEYS');
    expect(src).toContain('OWNERSHIP_TYPE_ADMIN_KEYS');
    expect(src).not.toContain("micro: 'sizeMicro'");
    expect(src).not.toContain("proprietorship: 'ownershipProprietorship'");
  });

  it('company directory preserves search query params on retry link', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/app/company/page.tsx'),
      'utf8',
    );
    expect(src).toContain('retryHref');
    expect(src).toContain('formatLocationPair');
    expect(src).toContain("../lib/format-location");
  });

  it('company detail uses formatAddressLine and formatLocationPair without raw comma concatenation', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/app/company/[id]/page.tsx'),
      'utf8',
    );
    expect(src).toContain('formatAddressLine([company.address, company.city, company.district, company.state])');
    expect(src).toContain('locationText={formatLocationPair(company.city, company.district)}');
    expect(src).not.toContain('{company.address}, {company.city}, {company.district}, {company.state}');
  });
});
