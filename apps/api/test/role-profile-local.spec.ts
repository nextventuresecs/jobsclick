import { it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module.js';
import { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { randomUUID } from 'node:crypto';

const cases = [
  {
    role: 'job_seeker',
    route: 'seeker',
    table: 'job_seeker_profiles',
    field: 'fullName',
    column: 'full_name',
    data: {
      city: 'Indore',
      seekerType: 'student',
      skills: ['Wiring'],
      preferredCategories: ['white'],
      dpdpConsentGiven: true,
    },
  },
  {
    role: 'employer',
    route: 'business',
    table: 'business_profiles',
    field: 'companyName',
    column: 'company_name',
    data: {
      ownershipType: 'Proprietorship',
      companySize: 'Micro',
      sector: 'Textiles',
      yearOfRegistration: '2011',
      commencementYear: '2012',
      founderOrDirector: 'Test Founder',
      designation: 'Director',
      directorPhotoUrl: 'https://example.invalid/photo.png',
      knowMyBusiness: 'Textile producer',
      productsBrief: 'Fabric',
      servicesBrief: 'Weaving',
      isMsme: true,
      udyamNumber: 'TEST123',
      isDpiitStartup: true,
      dpiitNumber: 'DPIIT123',
      address: 'Plot 4',
      city: 'Ujjain',
      district: 'Ujjain',
    },
  },
  {
    role: 'intermediary',
    route: 'institution',
    table: 'institution_profiles',
    field: 'institutionName',
    column: 'institution_name',
    data: {
      affiliation: 'University',
      address: 'Bhopal Road',
      contactPerson: 'Placement Cell',
      tradesOffered: ['Electrician'],
      annualCapacity: 100,
      principalName: 'Test Principal',
      affiliationCode: 'LOCAL-123',
      establishmentYear: 2001,
      placementBrochureUrl: 'https://example.org/placement.pdf',
      about: 'Local training centre for electrical trades.',
    },
  },
] as const;

it.runIf(process.env['WORKSPACE_LOCAL_TEST_KEY']).each(cases)(
  'writes and reads $route via local PostgREST',
  async ({ role, table, field, column, route, data }) => {
    const db = createClient<Database>(
      'http://127.0.0.1:54321',
      process.env['WORKSPACE_LOCAL_TEST_KEY']!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ProfileRepository)
      .useValue(new ProfileRepository(db, false))
      .compile();
    const app = mod.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    const id = randomUUID();
    const url = '/profiles/' + route + '/me';
    const headers = { 'x-user-id': id, 'x-user-role': role };
    try {
      const created = await db
        .from('users')
        .insert({ id, role, email: id + '@example.invalid', status: 'invited' });
      expect(created.error).toBeNull();
      for (const name of ['Workspace Fixture', 'Updated Fixture']) {
        const saved = await app.inject({
          method: 'PUT',
          url,
          headers,
          payload: { ...data, [field]: name },
        });
        expect(saved.statusCode, saved.payload.slice(0, 140)).toBe(200);
        const read = await db.from(table).select('*').eq('user_id', id).single();
        expect(read.error).toBeNull();
        expect(read.data).toMatchObject({ [column]: name });
        const fetched = await app.inject({ method: 'GET', url, headers });
        expect(fetched.json()).toMatchObject({
          [field]: name,
          ...(route !== 'seeker' ? data : {}),
        });
      }
    } finally {
      const cleanup = await db.from(table).delete().eq('user_id', id);
      const cleared = await db.from('users').delete().eq('id', id);
      await app.close();
      expect(cleanup.error ?? cleared.error).toBeNull();
    }
  },
  20000,
);
