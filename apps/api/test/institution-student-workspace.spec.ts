import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ROLES_KEY } from '../src/auth/guards/roles.guard.js';
import { ProfilesController } from '../src/profiles/profiles.controller.js';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import type { ProfileRepository } from '../src/database/repositories/profile.repository.js';

describe('PR 2: Sponsored-Student Workspace (INT-01, AUTH-05)', () => {
  it('registers @Roles guards on all 5 sponsored-student workspace endpoints', () => {
    const proto = ProfilesController.prototype;
    expect(Reflect.getMetadata(ROLES_KEY, proto.getInstitutionStudentApplications)).toEqual([
      'institution',
      'intermediary',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.getInstitutionStudentResume)).toEqual([
      'institution',
      'intermediary',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.getInstitutionStudentMessages)).toEqual([
      'institution',
      'intermediary',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.sendInstitutionStudentMessage)).toEqual([
      'institution',
      'intermediary',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.getInstitutionMessageInbox)).toEqual([
      'job_seeker',
    ]);
  });

  it('allows short digit tokens like HTML5 / Python 3 / B.Tech 2025 in resume summary while scrubbing contacts', async () => {
    const repo = {
      findInstitutionStudentResume: vi.fn().mockResolvedValue({
        name: 'Asha Verma',
        qualification: 'B.Tech 2025',
        city: 'Pune',
        skills: ['HTML5', 'Python 3', 'Call 9876543210', 'asha@example.com', 'C++'],
        experience_years: 2,
      }),
    } as unknown as ProfileRepository;

    const svc = new ProfilesService(repo);
    const resume = await svc.getInstitutionStudentResume('owner-1', 'profile-1');

    expect(resume).toEqual({
      name: 'Asha Verma',
      qualification: 'B.Tech 2025',
      city: 'Pune',
      skills: ['HTML5', 'Python 3', 'C++'],
      experienceYears: 2,
    });

    // URL/email/domain disguises in qualification must still be scrubbed
    for (const disguised of ['https://b.com', 'evil@b.com', 'b.com/form', 'B.Tech evil.com']) {
      (repo.findInstitutionStudentResume as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        name: 'Asha Verma',
        qualification: disguised,
        city: 'Pune',
        skills: [],
        experience_years: 2,
      });
      const scrubbed = await svc.getInstitutionStudentResume('owner-1', 'profile-1');
      expect(scrubbed.qualification).toBeNull();
    }
  });

  it('returns 404 for unknown/unscoped/cross-tenant students across applications, resume, and messages', async () => {
    const repo = {
      findInstitutionStudentApplications: vi.fn().mockResolvedValue(null),
      findInstitutionStudentResume: vi.fn().mockResolvedValue(null),
      findInstitutionStudentMessages: vi.fn().mockResolvedValue(null),
      sendInstitutionStudentMessage: vi.fn().mockResolvedValue(null),
    } as unknown as ProfileRepository;

    const svc = new ProfilesService(repo);
    await expect(svc.getInstitutionStudentApplications('owner-b', 'bad-id')).rejects.toThrow(
      NotFoundException,
    );
    await expect(svc.getInstitutionStudentResume('owner-b', 'bad-id')).rejects.toThrow(
      NotFoundException,
    );
    await expect(svc.getInstitutionStudentMessages('owner-b', 'bad-id')).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      svc.sendInstitutionStudentMessage('owner-b', 'bad-id', 'Welcome to campus drive'),
    ).rejects.toThrow(NotFoundException);
  });

  it('blocks direct phone numbers, emails, URLs, and obfuscated digits in institution notices', async () => {
    const repo = {
      sendInstitutionStudentMessage: vi.fn(),
    } as unknown as ProfileRepository;
    const svc = new ProfilesService(repo);

    const forbidden = [
      'Call me at 98765 43210',
      'Reach +91-98-7654-3210 today',
      'Email mentor@college.edu',
      'Visit https://example.com/form',
      'Ping ৯৮৭৬৫৪৩২১০',
    ];
    for (const body of forbidden) {
      await expect(
        svc.sendInstitutionStudentMessage('owner-1', 'profile-1', body),
      ).rejects.toThrow(BadRequestException);
    }
    expect(repo.sendInstitutionStudentMessage).not.toHaveBeenCalled();
  });

  it('allows clean plain-text notices and returns empty array for student inbox without messages', async () => {
    const created = {
      id: '11111111-1111-4111-8111-111111111111',
      body: 'Interview prep session tomorrow at 10 AM in Seminar Hall.',
      createdAt: '2026-12-27T10:00:00.000Z',
    };
    const repo = {
      sendInstitutionStudentMessage: vi.fn().mockResolvedValue(created),
      findInstitutionStudentMessages: vi.fn().mockResolvedValue(null),
    } as unknown as ProfileRepository;
    const svc = new ProfilesService(repo);

    await expect(
      svc.sendInstitutionStudentMessage('owner-1', 'profile-1', created.body),
    ).resolves.toEqual(created);
    await expect(svc.getInstitutionStudentMessages('student-1')).resolves.toEqual([]);
  });
});
