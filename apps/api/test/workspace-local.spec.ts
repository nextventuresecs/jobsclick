import { it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { SUPABASE_CLIENT } from '../src/database/supabase.provider.js';

it.runIf(process.env['WORKSPACE_LOCAL_TEST_KEY'])(
  'syncs bookmarks and limits application messages and read state to participants',
  async () => {
    const db = createClient<Database>(
      'http://127.0.0.1:54321',
      process.env['WORKSPACE_LOCAL_TEST_KEY']!,
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SUPABASE_CLIENT)
      .useValue(db)
      .compile();
    const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    const seeker = randomUUID(),
      employer = randomUUID(),
      outsider = randomUUID(),
      stranger = randomUUID(),
      job = randomUUID(),
      application = randomUUID();
    const school = randomUUID(),
      otherSchool = randomUUID(),
      campus = randomUUID(),
      otherCampus = randomUUID(),
      student = randomUUID();
    const users = [seeker, employer, outsider, stranger, school, otherSchool].map((id, i) => ({
      id,
      email: id + '@example.invalid',
      status: 'invited' as const,
      role:
        i >= 4
          ? ('intermediary' as const)
          : i % 2
            ? ('employer' as const)
            : ('job_seeker' as const),
    }));
    const call = (
      index: number,
      method: 'GET' | 'PUT' | 'POST' | 'DELETE',
      path: string,
      payload?: Record<string, string>,
    ) =>
      app.inject({
        url: '/workspace/' + path,
        method,
        headers: { 'x-user-id': users[index]!.id, 'x-user-role': users[index]!.role },
        payload,
      });
    try {
      expect((await db.from('users').insert(users)).error).toBeNull();
      const created = await db
        .from('jobs')
        .insert({
          id: job,
          employer_id: employer,
          title: 'Local electrician',
          city: 'Ujjain',
          description: 'Local fixture',
          is_active: true,
          category: 'blue',
        })
        .select('public_slug')
        .single();
      expect(created.error).toBeNull();
      const slug = created.data!.public_slug;
      expect(
        (
          await db
            .from('applications')
            .insert({ id: application, job_id: job, applicant_id: seeker })
        ).error,
      ).toBeNull();
      const saved = 'saved/' + slug;
      expect((await call(0, 'PUT', saved)).statusCode).toBe(200);
      await call(0, 'PUT', saved);
      expect((await call(0, 'GET', 'saved')).json()).toEqual([slug]);
      expect((await call(2, 'GET', 'saved')).json()).toEqual([]);
      expect((await call(1, 'GET', 'saved')).statusCode).toBe(403);
      await call(2, 'DELETE', saved);
      expect((await call(0, 'GET', 'saved')).json()).toEqual([slug]);
      await call(0, 'DELETE', saved);
      expect((await call(0, 'GET', 'saved')).json()).toEqual([]);
      const path = 'messages/' + application;
      for (const index of [2, 3])
        expect(
          (
            await call(
              index,
              'POST',
              path,
              index === 2 ? { reply: 'details' } : { text: 'Can we meet?' },
            )
          ).statusCode,
        ).toBe(404);
      expect((await call(1, 'POST', path, { text: 'Can we meet on Monday?' })).statusCode).toBe(
        201,
      );
      expect((await call(0, 'POST', path, { text: 'me@example.org' })).statusCode).toBe(400);
      expect((await call(0, 'POST', path, { reply: 'available' })).statusCode).toBe(201);
      const inbox = (await call(0, 'GET', 'inbox')).json();
      expect(inbox.threads[0].messages).toHaveLength(2);
      expect(JSON.stringify(inbox)).not.toContain('@example.invalid');
      const notice = inbox.notifications.find((n: { kind: string }) => n.kind === 'message');
      expect(notice.read).toBe(false);
      expect((await call(2, 'PUT', 'read', { key: notice.key })).statusCode).toBe(404);
      expect((await call(0, 'PUT', 'read', { key: notice.key })).statusCode).toBe(200);
      expect((await call(0, 'GET', 'inbox')).json().notifications).toContainEqual({
        ...notice,
        read: true,
      });
      for (const index of [2, 3])
        expect((await call(index, 'GET', 'inbox')).json().threads).toEqual([]);
      expect(
        (
          await db.from('institution_profiles').insert([
            { id: campus, user_id: school, institution_name: 'First College' },
            { id: otherCampus, user_id: otherSchool, institution_name: 'Second College' },
          ])
        ).error,
      ).toBeNull();
      expect(
        (
          await db.from('job_seeker_profiles').insert({
            id: student,
            user_id: seeker,
            institution_id: campus,
            full_name: 'Sample Candidate',
          })
        ).error,
      ).toBeNull();
      const inquiry = randomUUID();
      expect(
        (
          await db.from('institution_inquiries').insert({
            id: inquiry,
            institution_id: campus,
            student_name: 'Sample Prospect',
            student_phone: '9000000000',
            course_of_interest: 'Electrical',
          })
        ).error,
      ).toBeNull();
      for (const status of ['contacted', 'admitted', 'closed', 'new']) {
        const result = await db
          .from('institution_inquiries')
          .update({ status })
          .eq('id', inquiry)
          .select('status')
          .single();
        expect(result.error).toBeNull();
        expect(result.data?.status).toBe(status);
      }
      expect(
        (await db.from('institution_inquiries').update({ status: 'invalid' }).eq('id', inquiry))
          .error?.code,
      ).toBe('23514');
      const campusPath = 'messages/' + student;
      expect((await call(5, 'POST', campusPath, { text: 'Wrong school' })).statusCode).toBe(404);
      expect((await call(4, 'POST', campusPath, { text: 'Campus interview' })).statusCode).toBe(
        201,
      );
      expect((await call(0, 'POST', campusPath, { reply: 'thanks' })).statusCode).toBe(201);
      expect((await call(4, 'GET', 'inbox')).json().threads[0].messages).toHaveLength(2);
      expect(
        (
          await db
            .from('job_seeker_profiles')
            .update({ institution_id: otherCampus })
            .eq('id', student)
        ).error,
      ).toBeNull();
      expect((await call(4, 'GET', 'inbox')).json().threads).toEqual([]);
      expect((await call(5, 'GET', 'inbox')).json().threads[0].messages).toEqual([]);
    } finally {
      await db.from('job_seeker_profiles').delete().eq('id', student);
      await db.from('institution_inquiries').delete().eq('institution_id', campus);
      await db.from('institution_profiles').delete().in('id', [campus, otherCampus]);
      await db.from('applications').delete().eq('id', application);
      await db.from('jobs').delete().eq('id', job);
      const clean = await db
        .from('users')
        .delete()
        .in(
          'id',
          users.map((u) => u.id),
        );
      await app.close();
      expect(clean.error).toBeNull();
    }
  },
  60000,
);
