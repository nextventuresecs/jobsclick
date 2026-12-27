import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { isStrictEnv } from '@indian-job-portal/validation';
import fs from 'node:fs';
import path from 'node:path';

export const SUPABASE_CLIENT = Symbol('SUPABASE_CLIENT');

export interface DatabasePersistenceState {
  users: Record<string, unknown>;
  job_seeker_profiles: Record<string, unknown>;
  business_profiles: Record<string, unknown>;
  institution_profiles: Record<string, unknown>;
  jobs: Record<string, unknown>;
  applications: Record<string, unknown>;
  audit_logs: Record<string, unknown>;
  credit_ledgers: Record<string, unknown>;
  payments: Record<string, unknown>;
  institution_inquiries: Record<string, unknown>;
  institution_sponsorships: Record<string, unknown>;
  institution_student_messages: Record<string, unknown>;
  broadcast_campaigns: Record<string, unknown>;
  broadcast_deliveries: Record<string, unknown>;
  job_alerts: Record<string, unknown>;
  alert_deliveries: Record<string, unknown>;
  corporate_tie_ups: Record<string, unknown>;
  placement_applications: Record<string, unknown>;
  states: Record<string, unknown>;
  districts: Record<string, unknown>;
  pincodes: Record<string, unknown>;
  geo_import_runs: Record<string, unknown>;
  location_submissions: Record<string, unknown>;
  privacy_erasure_requests: Record<string, unknown>;
  seeker_portfolio_items: Record<string, unknown>;
  seeker_social_posts: Record<string, unknown>;
}

export class PersistentDatabaseStore {
  private static instance: PersistentDatabaseStore;
  private filePath: string = '';
  private locks: Map<string, Promise<unknown>> = new Map();
  private state: DatabasePersistenceState = {
    users: {},
    job_seeker_profiles: {},
    business_profiles: {},
    institution_profiles: {},
    jobs: {},
    applications: {},
    audit_logs: {},
    credit_ledgers: {},
    payments: {},
    institution_inquiries: {},
    institution_sponsorships: {},
    institution_student_messages: {},
    broadcast_campaigns: {},
    broadcast_deliveries: {},
    job_alerts: {},
    alert_deliveries: {},
    corporate_tie_ups: {},
    placement_applications: {},
    states: {},
    districts: {},
    pincodes: {},
    geo_import_runs: {},
    location_submissions: {},
    privacy_erasure_requests: {},
    seeker_portfolio_items: {},
    seeker_social_posts: {},
  };

  private constructor() {
    if (isStrictEnv()) {
      this.filePath = '';
      return;
    }
    const dir = path.resolve(process.cwd(), '.scratch');
    if (!fs.existsSync(dir)) {
      try {
        fs.mkdirSync(dir, { recursive: true });
      } catch {
        // ignore
      }
    }
    this.filePath = path.join(dir, 'db-persistence.json');
    this.load();
  }

  public static getInstance(): PersistentDatabaseStore {
    if (!PersistentDatabaseStore.instance) {
      PersistentDatabaseStore.instance = new PersistentDatabaseStore();
    }
    return PersistentDatabaseStore.instance;
  }

  public async withLock<T>(resourceId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(resourceId) || Promise.resolve();
    let release: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(resourceId, next);

    try {
      await prev;
      return await fn();
    } finally {
      release!();
      if (this.locks.get(resourceId) === next) {
        this.locks.delete(resourceId);
      }
    }
  }

  private load(): void {
    if (isStrictEnv()) {
      throw new Error(
        'PersistentDatabaseStore file loading is prohibited in production mode. Supabase PostgreSQL must be the sole authority.',
      );
    }
    try {
      if (this.filePath && fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        this.state = {
          users: parsed.users || {},
          job_seeker_profiles: parsed.job_seeker_profiles || {},
          business_profiles: parsed.business_profiles || {},
          institution_profiles: parsed.institution_profiles || {},
          jobs: parsed.jobs || {},
          applications: parsed.applications || {},
          audit_logs: parsed.audit_logs || {},
          credit_ledgers: parsed.credit_ledgers || {},
          payments: parsed.payments || {},
          institution_inquiries: parsed.institution_inquiries || {},
          institution_sponsorships: parsed.institution_sponsorships || {},
          institution_student_messages: parsed.institution_student_messages || {},
          broadcast_campaigns: parsed.broadcast_campaigns || {},
          broadcast_deliveries: parsed.broadcast_deliveries || {},
          job_alerts: parsed.job_alerts || {},
          alert_deliveries: parsed.alert_deliveries || {},
          corporate_tie_ups: parsed.corporate_tie_ups || {},
          placement_applications: parsed.placement_applications || {},
          states: parsed.states || {},
          districts: parsed.districts || {},
          pincodes: parsed.pincodes || {},
          geo_import_runs: parsed.geo_import_runs || {},
          location_submissions: parsed.location_submissions || {},
          privacy_erasure_requests: parsed.privacy_erasure_requests || {},
          seeker_portfolio_items: parsed.seeker_portfolio_items || {},
          seeker_social_posts: parsed.seeker_social_posts || {},
        };
      }
    } catch {
      // ignore parse errors and start fresh
    }
  }

  public save(): void {
    if (isStrictEnv()) {
      throw new Error(
        'PersistentDatabaseStore file persistence is disabled in production. Supabase PostgreSQL must be the sole source of truth.',
      );
    }
    try {
      if (this.filePath && fs.existsSync(this.filePath)) {
        try {
          const onDisk = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
          if (onDisk.alert_deliveries) {
            this.state.alert_deliveries = { ...onDisk.alert_deliveries, ...this.state.alert_deliveries };
          }
          if (onDisk.broadcast_deliveries) {
            this.state.broadcast_deliveries = { ...onDisk.broadcast_deliveries, ...this.state.broadcast_deliveries };
          }
        } catch {
          // ignore parse errors
        }
      }
      if (this.filePath) {
        fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
      }
    } catch {
      // ignore write errors in restricted environments
    }
  }

  public getTable<T = unknown>(table: keyof DatabasePersistenceState): Record<string, T> {
    if (isStrictEnv()) {
      throw new Error(
        `PersistentDatabaseStore read operation on "${table}" is prohibited in production mode. Supabase PostgreSQL must be the sole authority.`,
      );
    }
    if (table === 'alert_deliveries' || table === 'broadcast_deliveries') {
      try {
        if (this.filePath && fs.existsSync(this.filePath)) {
          const onDisk = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
          if (onDisk[table]) {
            this.state[table] = { ...this.state[table], ...onDisk[table] };
          }
        }
      } catch {
        // ignore read errors
      }
    }
    return this.state[table] as Record<string, T>;
  }

  public setRow<T = unknown>(table: keyof DatabasePersistenceState, id: string, row: T): void {
    if (isStrictEnv()) {
      throw new Error(
        `PersistentDatabaseStore write operation on "${table}" is prohibited in production mode. Supabase PostgreSQL must be the sole authority.`,
      );
    }
    (this.state[table] as Record<string, T>)[id] = row;
    this.save();
  }

  public deleteRow(table: keyof DatabasePersistenceState, id: string): void {
    if (isStrictEnv()) {
      throw new Error(
        `PersistentDatabaseStore delete operation on "${table}" is prohibited in production mode. Supabase PostgreSQL must be the sole authority.`,
      );
    }
    delete this.state[table][id];
    this.save();
  }

  public clearTable(table: keyof DatabasePersistenceState): void {
    if (isStrictEnv()) {
      throw new Error(
        `PersistentDatabaseStore clear operation on "${table}" is prohibited in production mode. Supabase PostgreSQL must be the sole authority.`,
      );
    }
    this.state[table] = {};
    this.save();
  }
}

export function createSupabaseClient(): SupabaseClient<Database> {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];

  if (isStrictEnv()) {
    if (!url || !url.trim() || url.includes('localhost') || url.includes('127.0.0.1')) {
      throw new Error('SUPABASE_URL must be set and cannot point to localhost in production/staging');
    }
    if (!key || !key.trim() || key === 'dummy-service-role-key' || key.toLowerCase().includes('dummy')) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY must be set and cannot be a dummy value in production/staging');
    }
  }

  return createClient<Database>(url || 'http://localhost:54321', key || 'dummy-service-role-key', {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
