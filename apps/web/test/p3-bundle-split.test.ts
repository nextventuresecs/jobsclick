import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('Bundle splitting via next/dynamic (P3)', () => {
  it('workspace/page.tsx dynamically imports all 4 role workspaces with ssr: false', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/app/workspace/page.tsx'),
      'utf8',
    );
    expect(src).toContain("import dynamic from 'next/dynamic'");
    expect(src).toMatch(/const SeekerWorkspace = dynamic\(/);
    expect(src).toMatch(/const EmployerWorkspace = dynamic\(/);
    expect(src).toMatch(/const InstitutionWorkspace = dynamic\(/);
    expect(src).toMatch(/const AdminWorkspace = dynamic(?:<[^>]*>)?\(/);
    expect(src).toContain('ssr: false');
    expect(src).not.toMatch(/^import \{ SeekerWorkspace \}/m);
    expect(src).not.toMatch(/^import \{ EmployerWorkspace \}/m);
    expect(src).not.toMatch(/^import \{ InstitutionWorkspace \}/m);
    expect(src).not.toMatch(/^import \{ AdminWorkspace \}/m);
  });

  it('ClientProviders.tsx lazily loads AuthModal and LinkPhoneModal only when needed', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/ClientProviders.tsx'),
      'utf8',
    );
    expect(src).toContain("import dynamic from 'next/dynamic'");
    expect(src).toMatch(/const AuthModal = dynamic(?:<[^>]*>)?\(/);
    expect(src).toMatch(/const LinkPhoneModal = dynamic\(/);
    expect(src).toContain('isAuthModalOpen');
    expect(src).toContain('requiresPhoneLink');
    expect(src).not.toMatch(/^import \{ AuthModal \}/m);
    expect(src).not.toMatch(/^import \{ LinkPhoneModal \}/m);
  });
});
