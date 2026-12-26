import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('P2 accessibility & mobile tap targets (#14, #15)', () => {
  it('#14 WorkspaceAccountMenu registers a document Escape keydown handler and restores focus', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/layout/WorkspaceAccountMenu.tsx'),
      'utf8',
    );
    expect(src).toContain("document.addEventListener('keydown'");
    expect(src).toContain("document.removeEventListener('keydown'");
    expect(src).toContain("event.key !== 'Escape'");
    expect(src).toContain('trigger.current?.focus()');
  });

  it('#15 targeted mobile controls enforce min-h-12 (48px)', () => {
    const checks: ReadonlyArray<{ file: string; mustContain: string[] }> = [
      {
        file: '../src/components/workspaces/employer/EmployerHeader.tsx',
        mustContain: ['min-h-12 items-center rounded-lg bg-sky-600'],
      },
      {
        file: '../src/components/workspaces/employer/EmployerOverviewTab.tsx',
        mustContain: ['inline-flex min-h-12 items-center gap-1 rounded-lg px-2 py-1'],
      },
      {
        file: '../src/components/workspaces/seeker/SeekerOverviewTab.tsx',
        mustContain: ['mt-2 min-h-12 text-left text-xs font-bold text-sky-700'],
      },
      {
        file: '../src/components/workspaces/seeker/SeekerHomeTab.tsx',
        mustContain: [
          'inline-flex min-h-12 items-center gap-1.5 rounded-lg border border-amber-300',
          'inline-flex min-h-12 shrink-0 items-center rounded-full px-4',
        ],
      },
      {
        file: '../src/components/workspaces/admin/MsmeBroadcastConsole.tsx',
        mustContain: ['min-h-12 px-4 rounded-lg text-xs font-semibold border cursor-pointer'],
      },
      {
        file: '../src/components/jobs/InlineJobsFilters.tsx',
        mustContain: [
          'min-h-12 h-12 cursor-pointer appearance-none rounded-full',
          'inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full',
          'inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center rounded-full',
          'inline-flex min-h-12 shrink-0 items-center px-2 text-xs font-semibold',
          'inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full',
        ],
      },
    ];

    for (const check of checks) {
      const src = readFileSync(resolve(__dirname, check.file), 'utf8');
      for (const snippet of check.mustContain) {
        expect(src, `${check.file} missing "${snippet}"`).toContain(snippet);
      }
    }
  });
});
