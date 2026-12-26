import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GeneratedDatabase as Database } from '@indian-job-portal/database';
import {
  workspaceSlug,
  workspaceThread,
  workspaceReply,
  workspaceText,
  workspaceRead,
  type WorkspaceConversation,
  type WorkspaceInbox,
  type WorkspaceNotice,
} from '@indian-job-portal/validation';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard, Roles } from '../auth/guards/roles.guard.js';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';

function checked<T>(result: { data: T | null; error: unknown }): T {
  if (result.error || result.data === null)
    throw new ServiceUnavailableException({ code: 'WORKSPACE_UNAVAILABLE' });
  return result.data;
}
function written(result: { error: unknown }) {
  if (result.error) throw new ServiceUnavailableException({ code: 'WORKSPACE_WRITE_FAILED' });
  return { ok: true };
}
function missing(): never {
  throw new NotFoundException({ code: 'WORKSPACE_NOT_FOUND' });
}
function invalid(): never {
  throw new BadRequestException({ code: 'INVALID_WORKSPACE_INPUT' });
}
function deny(): never {
  throw new ForbiddenException({ code: 'WORKSPACE_FORBIDDEN' });
}

@Controller('workspace')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('job_seeker', 'employer', 'intermediary')
export class WorkspaceController {
  constructor(@Inject(SUPABASE_CLIENT) private readonly db: SupabaseClient<Database>) {}

  @Get('saved')
  @Header('Cache-Control', 'private, no-store')
  async saved(@CurrentUser() user: AuthUser) {
    if (user.role !== 'job_seeker') deny();
    const slugs: string[] = [];
    for (let start = 0; ; start += 250) {
      const rows = checked(
        await this.db
          .from('workspace_saved_jobs')
          .select('jobs!inner(public_slug)')
          .eq('user_id', user.id)
          .order('created_at')
          .order('job_id')
          .range(start, start + 249),
      );
      for (const row of rows) slugs.push(row.jobs.public_slug);
      if (rows.length < 250) return slugs;
    }
  }
  private async lookup(user: AuthUser, slug: string) {
    if (user.role !== 'job_seeker') deny();
    if (!workspaceSlug.safeParse(slug).success) invalid();
    const result = await this.db
      .from('jobs')
      .select('id,is_active,expiry_date')
      .eq('public_slug', slug)
      .maybeSingle();
    written(result);
    return result.data;
  }
  @Put('saved/:slug')
  async save(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    const job = await this.lookup(user, slug);
    if (!job?.is_active || (job.expiry_date && Date.parse(job.expiry_date) <= Date.now()))
      missing();
    return written(
      await this.db
        .from('workspace_saved_jobs')
        .upsert(
          { user_id: user.id, job_id: job.id },
          { ignoreDuplicates: true, onConflict: 'user_id,job_id' },
        ),
    );
  }
  @Delete('saved/:slug')
  async remove(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    const job = await this.lookup(user, slug);
    if (!job) return { ok: true };
    return written(
      await this.db
        .from('workspace_saved_jobs')
        .delete()
        .eq('user_id', user.id)
        .eq('job_id', job.id),
    );
  }

  private async conversations(user: AuthUser, only?: string) {
    const threads: (WorkspaceConversation & { campusId?: string })[] = [];
    if (user.role === 'job_seeker' || user.role === 'employer') {
      for (let i = 0; ; i += 250) {
        let query = this.db
          .from('applications')
          .select('id,status,updated_at,jobs!inner(title,employer_id)')
          .order('id');
        query =
          user.role === 'job_seeker'
            ? query.eq('applicant_id', user.id)
            : query.eq('jobs.employer_id', user.id);
        if (only) query = query.eq('id', only);
        const rows = checked(await query.range(i, i + 249));
        for (const row of rows)
          threads.push({
            id: row.id,
            kind: 'application',
            title: row.jobs.title,
            status: row.status,
            updatedAt: row.updated_at,
            messages: [],
          });
        if (rows.length < 250) break;
      }
    }
    if (user.role === 'intermediary' || user.role === 'job_seeker') {
      for (let i = 0; ; i += 250) {
        let query = this.db
          .from('job_seeker_profiles')
          .select('id,updated_at,institution_profiles!inner(id,user_id,institution_name)')
          .order('id');
        query =
          user.role === 'intermediary'
            ? query.eq('institution_profiles.user_id', user.id)
            : query.eq('user_id', user.id);
        if (only) query = query.eq('id', only);
        const rows = checked(await query.range(i, i + 249));
        for (const row of rows)
          threads.push({
            id: row.id,
            kind: 'campus',
            campusId: row.institution_profiles.id,
            title: row.institution_profiles.institution_name,
            status: '',
            updatedAt: row.updated_at,
            messages: [],
          });
        if (rows.length < 250) break;
      }
    }
    if (!['job_seeker', 'employer', 'intermediary'].includes(user.role)) deny();
    return threads;
  }

  @Post('messages/:thread')
  async send(@CurrentUser() user: AuthUser, @Param('thread') id: string, @Body() body: unknown) {
    if (!workspaceThread.safeParse(id).success) invalid();
    const parsed =
      user.role === 'job_seeker' ? workspaceReply.safeParse(body) : workspaceText.safeParse(body);
    if (!parsed.success) invalid();
    const threads = await this.conversations(user, id);
    const thread = threads[0];
    if (!thread || threads.length !== 1) missing();
    return written(
      await this.db.from('workspace_messages').insert({
        sender_id: user.id,
        application_id: thread.kind === 'application' ? thread.id : null,
        student_id: thread.kind === 'campus' ? thread.id : null,
        institution_id: thread.campusId ?? null,
        body: 'text' in parsed.data ? parsed.data.text : null,
        reply: 'reply' in parsed.data ? parsed.data.reply : null,
      }),
    );
  }

  @Get('inbox')
  @Header('Cache-Control', 'private, no-store')
  async inbox(@CurrentUser() user: AuthUser): Promise<WorkspaceInbox> {
    const threads = await this.conversations(user);
    const byId = new Map(threads.map((t) => [t.id, t]));
    const notifications: WorkspaceNotice[] = threads
      .filter((t) => t.kind === 'application')
      .map((t) => ({
        key: t.kind + '-' + t.id + '-' + t.updatedAt,
        thread: t.id,
        title: t.title,
        status: t.status,
        kind: t.kind,
        time: t.updatedAt,
        read: false,
      }));
    for (const kind of ['application', 'campus'] as const) {
      const ids = threads.filter((t) => t.kind === kind).map((t) => t.id);
      const column = kind === 'application' ? 'application_id' : 'student_id';
      for (let start = 0; start < ids.length; start += 50) {
        for (let i = 0; ; i += 250) {
          const rows = checked(
            await this.db
              .from('workspace_messages')
              .select('id,application_id,student_id,institution_id,sender_id,body,reply,created_at')
              .in(column, ids.slice(start, start + 50))
              .order('created_at')
              .order('id')
              .range(i, i + 249),
          );
          for (const row of rows) {
            const thread = byId.get(row[column] ?? '');
            if (
              !thread ||
              thread.kind !== kind ||
              (kind === 'campus' && thread.campusId !== row.institution_id)
            )
              continue;
            const mine = row.sender_id === user.id;
            thread.messages.push({
              id: row.id,
              mine,
              sentAt: row.created_at,
              text: row.body,
              reply: row.reply,
            });
            if (!mine)
              notifications.push({
                key: 'message-' + row.id,
                kind: 'message',
                thread: thread.id,
                title: thread.title,
                status: '',
                time: row.created_at,
                read: false,
              });
          }
          if (rows.length < 250) break;
        }
      }
    }
    if (user.role === 'intermediary') {
      const inquiries = checked(
        await this.db
          .from('institution_inquiries')
          .select('id,course_of_interest,created_at,institution_profiles!inner(user_id)')
          .eq('institution_profiles.user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(100),
      );
      for (const item of inquiries)
        notifications.push({
          key: 'inquiry-' + item.id,
          kind: 'inquiry',
          thread: null,
          title: item.course_of_interest,
          status: '',
          time: item.created_at,
          read: false,
        });
    }
    const read = new Set<string>();
    for (let i = 0; ; i += 250) {
      const rows = checked(
        await this.db
          .from('workspace_reads')
          .select('event_key')
          .eq('user_id', user.id)
          .order('event_key')
          .range(i, i + 249),
      );
      for (const row of rows) read.add(row.event_key);
      if (rows.length < 250) break;
    }
    for (const n of notifications) n.read = read.has(n.key);
    const latest = (t: WorkspaceConversation) =>
      Math.max(Date.parse(t.updatedAt), Date.parse(t.messages.at(-1)?.sentAt ?? t.updatedAt));
    return {
      threads: threads
        .map(({ id, kind, title, status, updatedAt, messages }) => ({
          id,
          kind,
          title,
          status,
          updatedAt,
          messages,
        }))
        .sort((a, b) => latest(b) - latest(a)),
      notifications: notifications.sort((a, b) => Date.parse(b.time) - Date.parse(a.time)),
    };
  }

  @Put('read')
  async read(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = workspaceRead.safeParse(body);
    if (!parsed.success) invalid();
    const { notifications } = await this.inbox(user);
    const items = notifications.filter(
      (n) => !n.read && (parsed.data.key === 'all' || n.key === parsed.data.key),
    );
    if (!items.length) {
      if (parsed.data.key !== 'all' && !notifications.some((n) => n.key === parsed.data.key))
        missing();
      return { ok: true };
    }
    return written(
      await this.db.from('workspace_reads').upsert(
        items.map((n) => ({ user_id: user.id, event_key: n.key })),
        { ignoreDuplicates: true, onConflict: 'user_id,event_key' },
      ),
    );
  }
}
