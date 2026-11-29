import { describe, it, expect } from 'vitest';
import { resolveWorkspaceKind } from '../src/app/workspace/workspace-role';

describe('Issue #180: Workspace role routing normalization', () => {
  it('routes all institutional role variants to institution workspace', () => {
    expect(resolveWorkspaceKind('intermediary')).toBe('institution');
    expect(resolveWorkspaceKind('institution')).toBe('institution');
    expect(resolveWorkspaceKind('institution_admin')).toBe('institution');
  });

  it('routes msme_admin and msme_dept to msme_admin workspace', () => {
    expect(resolveWorkspaceKind('msme_admin')).toBe('msme_admin');
    expect(resolveWorkspaceKind('msme_dept')).toBe('msme_admin');
  });

  it('routes admin and platform_admin to admin workspace', () => {
    expect(resolveWorkspaceKind('admin')).toBe('admin');
    expect(resolveWorkspaceKind('platform_admin')).toBe('admin');
  });

  it('routes job_seeker, jobseeker, and employer cleanly', () => {
    expect(resolveWorkspaceKind('job_seeker')).toBe('seeker');
    expect(resolveWorkspaceKind('jobseeker')).toBe('seeker');
    expect(resolveWorkspaceKind('employer')).toBe('employer');
  });
});
