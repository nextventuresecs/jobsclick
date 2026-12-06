import { Injectable, Inject, Optional, BadRequestException, InternalServerErrorException, ForbiddenException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { isTestEnv, isStrictEnv } from '@indian-job-portal/validation';
import type { Database, ApplicationRow } from '@indian-job-portal/database';
import { SUPABASE_CLIENT, PersistentDatabaseStore } from '../supabase.provider.js';
import {
  type AuthorizationContext,
  requireAuthorizationContext,
  requirePermission,
  assertTenantMatchOrAdmin,
} from '../../auth/authorization-context.js';

@Injectable()
export class ApplicationRepository {
  private persistentStore = PersistentDatabaseStore.getInstance();
  private isTestMode = isTestEnv();

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient<Database>,
    @Optional() isTestMode?: boolean,
  ) {
    if (isTestEnv() && typeof isTestMode === 'boolean') {
      this.isTestMode = isTestMode;
    }
  }

  async create(application: ApplicationRow): Promise<ApplicationRow> {
    if (this.isTestMode) {
      this.persistentStore.setRow('applications', application.id, application);
      return application;
    }

    const { error } = await this.supabase.rpc('rpc_submit_free_application', {
      p_id: application.id,
      p_applicant_id: application.applicant_id,
      p_job_id: application.job_id,
      p_created_at: application.created_at,
    });
    if (error?.message === 'JOB_NOT_ACTIVE') {
      throw new BadRequestException({ code: 'JOB_NOT_ACTIVE', message: 'Job is no longer active' });
    }
    if (error?.message === 'APPLICATION_FORBIDDEN') {
      throw new ForbiddenException({ code: 'APPLICATION_FORBIDDEN' });
    }
    if (error?.code === '23505') {
      throw new BadRequestException({ code: 'APPLICATION_ALREADY_SUBMITTED', message: 'You have already applied to this job' });
    }
    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    return application;
  }

  async findById(id: string): Promise<ApplicationRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('applications')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as ApplicationRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const apps = this.persistentStore.getTable<ApplicationRow>('applications');
    return apps[id] || null;
  }

  async findByJobAndApplicant(jobId: string, applicantId: string): Promise<ApplicationRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('applications')
          .select('*')
          .eq('job_id', jobId)
          .eq('applicant_id', applicantId)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as ApplicationRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const apps = this.persistentStore.getTable<ApplicationRow>('applications');
    return (
      Object.values(apps).find((a) => a.job_id === jobId && a.applicant_id === applicantId) || null
    );
  }

  async findByJobId(jobId: string): Promise<ApplicationRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('applications')
          .select('*')
          .eq('job_id', jobId);
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as ApplicationRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const apps = this.persistentStore.getTable<ApplicationRow>('applications');
    return Object.values(apps).filter((a) => a.job_id === jobId);
  }

  async findByApplicantId(applicantId: string): Promise<ApplicationRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('applications')
          .select('*')
          .eq('applicant_id', applicantId);
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as ApplicationRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const apps = this.persistentStore.getTable<ApplicationRow>('applications');
    return Object.values(apps).filter((a) => a.applicant_id === applicantId);
  }

  async updateStatus(id: string, status: string): Promise<ApplicationRow | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const updated: ApplicationRow = {
      ...existing,
      status,
      updated_at: new Date().toISOString(),
    };

    if (this.isTestMode) {
      this.persistentStore.setRow('applications', id, updated);
      return updated;
    }

    const { error } = await this.supabase.from('applications').update({ status, updated_at: updated.updated_at }).eq('id', id);
    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    return updated;
  }

  async findByJobIdForEmployer(
    ctx: AuthorizationContext,
    jobId: string,
    jobOwnerId: string,
  ): Promise<ApplicationRow[]> {
    const verified = requireAuthorizationContext(ctx);
    requirePermission(verified, 'applications:read');
    assertTenantMatchOrAdmin(verified, jobOwnerId);
    return this.findByJobId(jobId);
  }

  async updateStatusForEmployer(
    ctx: AuthorizationContext,
    id: string,
    expectedJobId: string,
    jobOwnerId: string,
    status: string,
  ): Promise<ApplicationRow | null> {
    const verified = requireAuthorizationContext(ctx);
    requirePermission(verified, 'applications:write');
    assertTenantMatchOrAdmin(verified, jobOwnerId);

    const existing = await this.findById(id);
    if (!existing) return null;
    if (existing.job_id !== expectedJobId) {
      throw new ForbiddenException('Application does not belong to authorized job');
    }

    const updated: ApplicationRow = {
      ...existing,
      status,
      updated_at: new Date().toISOString(),
    };

    if (this.isTestMode) {
      this.persistentStore.setRow('applications', id, updated);
      return updated;
    }

    const { error } = await this.supabase
      .from('applications')
      .update({ status, updated_at: updated.updated_at })
      .eq('id', id)
      .eq('job_id', expectedJobId);
    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    return updated;
  }

  async findAll(limit = 1000): Promise<ApplicationRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('applications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit);
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as ApplicationRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const apps = this.persistentStore.getTable<ApplicationRow>('applications');
    return Object.values(apps).slice(0, limit);
  }
}
