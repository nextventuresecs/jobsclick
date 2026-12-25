import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import type { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import type { UserRepository } from '../src/database/repositories/user.repository.js';
import type { LocationRepository } from '../src/database/repositories/location.repository.js';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

function makeService(supabase?: SupabaseClient<Database>): ProfilesService {
  return new ProfilesService(
    {} as ProfileRepository,
    {} as UserRepository,
    {} as LocationRepository,
    undefined,
    supabase,
  );
}

describe('ProfilesService.uploadSeekerMedia', () => {
  it('uploads a valid PNG into a server-derived user path', async () => {
    const upload = vi.fn().mockResolvedValue({ error: null });
    const getPublicUrl = vi.fn((path: string) => ({
      data: { publicUrl: `https://cdn.example.com/profile-media/${path}` },
    }));
    const supabase = {
      storage: {
        from: vi.fn().mockReturnValue({ upload, getPublicUrl }),
      },
    } as unknown as SupabaseClient<Database>;

    const service = makeService(supabase);
    const result = await service.uploadSeekerMedia('user-123', 'photo', VALID_PNG, 'image/png');

    expect(result.kind).toBe('photo');
    expect(result.path).toMatch(/^user-123\/photo-[0-9a-f-]+\.png$/);
    expect(result.url).toBe(`https://cdn.example.com/profile-media/${result.path}`);
    expect(upload).toHaveBeenCalledWith(result.path, VALID_PNG, {
      contentType: 'image/png',
      upsert: false,
    });
  });

  it('rejects unsupported MIME types', async () => {
    const service = makeService();
    await expect(
      service.uploadSeekerMedia('user-123', 'photo', VALID_PNG, 'image/svg+xml'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects mismatched magic bytes', async () => {
    const service = makeService();
    await expect(
      service.uploadSeekerMedia('user-123', 'cover', VALID_PNG, 'image/jpeg'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects files larger than 2 MB', async () => {
    const oversized = Buffer.alloc(2 * 1024 * 1024 + 1, 0);
    VALID_PNG.copy(oversized, 0);
    const service = makeService();
    await expect(
      service.uploadSeekerMedia('user-123', 'logo', oversized, 'image/png'),
    ).rejects.toThrow(BadRequestException);
  });

  it('fails closed when storage client is unavailable', async () => {
    const service = makeService(undefined);
    await expect(
      service.uploadSeekerMedia('user-123', 'photo', VALID_PNG, 'image/png'),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
