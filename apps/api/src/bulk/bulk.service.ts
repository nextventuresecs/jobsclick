import { randomUUID } from 'node:crypto';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Injectable, NotFoundException, BadRequestException, ConflictException, ForbiddenException, Inject, Optional, Logger, ServiceUnavailableException } from '@nestjs/common';
import { BulkUploadInput, InviteWaveInput, normalizeIndianPhone, isTestEnv, isStrictEnv } from '@indian-job-portal/validation';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { parse as parseCsvSync } from 'csv-parse/sync';
import { QstashService } from '../qstash/qstash.service.js';
import { QueueService } from '../queue/queue.service.js';
import { AuditLogRepository } from '../database/repositories/audit-log.repository.js';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';
import { createActorAuthorizationContext, requirePermission } from '../auth/authorization-context.js';
import type { TaskStatus } from '@indian-job-portal/database';
import { xlsxRosterToCsv } from './xlsx-roster.js';
import type { reviewLegacyStudentInviteRepairSchema, submitLegacyStudentInviteRepairSchema } from '@indian-job-portal/validation';
import type { z } from 'zod';

if (typeof globalThis.WebSocket === 'undefined') {
  // @ts-expect-error polyfill for Node 20 runtime compatibility with Supabase realtime-js
  globalThis.WebSocket = class MockWebSocket {
    constructor() {}
    send() {}
    close() {}
    addEventListener() {}
    removeEventListener() {}
  };
}

export interface BulkBatchRecord {
  createdBy?: string | null;
  institutionId?: string | null;
  id: string;
  source: string;
  entityType: 'student' | 'employer';
  totalRows: number;
  processedRows: number;
  validRows: number;
  errorRows: number;
  status: TaskStatus;
  qstashMessageId: string | null;
  failureReason: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  errorCsvContent?: string;
}

export interface InviteWaveRecord {
  id: string;
  createdBy?: string | null;
  batchId: string;
  waveSize: number;
  costPerSmsInr: number;
  channel?: 'sms' | 'email';
  totalCostInr: number;
  status: TaskStatus;
  sentCount: number;
  failedCount: number;
  qstashMessageId?: string | null;
  createdAt: string;
}

function parseCsv(csvText: string): Array<Record<string, string>> {
  try {
    return parseCsvSync(csvText, {
      columns: (headers: string[]) => {
        const hasAadhaar = headers.some((header) => {
          const normalized = header.normalize('NFKC').toLowerCase().replace(/[^a-z]/g, '');
          return /aadhaar|aadhar/.test(normalized)
            || /^uid(?:ai|number|no)?$/.test(normalized)
            || header.includes('आधार');
        });
        if (hasAadhaar) throw new BadRequestException({ code: 'BULK_AADHAAR_UNSUPPORTED' });
        return headers;
      },
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count_less: true,
    }) as Array<Record<string, string>>;
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException('BULK_CSV_INVALID');
  }
}

@Injectable()
export class BulkService {
  async submitLegacyInviteRepair(actorId: string, input: z.infer<typeof submitLegacyStudentInviteRepairSchema>) {
    const { data, error } = await this.supabase.rpc('submit_legacy_student_invite_repair', {
      p_actor: actorId, p_batch: input.batchId, p_student: input.studentId,
      p_roster_record: input.rosterRecordId, p_phone: input.phone,
    });
    if (error) throw new ServiceUnavailableException({ code: 'LEGACY_INVITE_REPAIR_UNAVAILABLE' });
    if (!data) throw new NotFoundException({ code: 'LEGACY_INVITE_REPAIR_INELIGIBLE' });
    return { caseId: data };
  }

  async reviewLegacyInviteRepair(actorId: string, input: z.infer<typeof reviewLegacyStudentInviteRepairSchema>) {
    const { data, error } = await this.supabase.rpc('review_legacy_student_invite_repair', {
      p_reviewer: actorId, p_case: input.caseId, p_approve: input.action === 'approve',
      p_confirmed_phone: input.action === 'approve' ? input.confirmedPhone : null,
    });
    if (error && error.code !== '23505') throw new ServiceUnavailableException({ code: 'LEGACY_INVITE_REPAIR_UNAVAILABLE' });
    if (!data) throw new ConflictException({ code: 'LEGACY_INVITE_REPAIR_RECONCILIATION_REQUIRED' });
    return { caseId: input.caseId, result: data };
  }

  private readonly logger = new Logger(BulkService.name);
  private supabase: SupabaseClient;
  private isTestMode = isTestEnv();

  private memBatches = new Map<string, BulkBatchRecord>();
  private memWaves = new Map<string, InviteWaveRecord>();

  constructor(
    @Inject(QstashService) private readonly qstashService: QstashService,
    @Inject(QueueService) private readonly queueService: QueueService,
    @Optional() @Inject(AuditLogRepository) private readonly auditLogRepo?: AuditLogRepository,
    @Optional() @Inject(SUPABASE_CLIENT) injectedSupabase?: SupabaseClient,
  ) {
    if (injectedSupabase) {
      this.supabase = injectedSupabase;
      return;
    }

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

    this.supabase = createClient(url || 'http://localhost:54321', key || 'dummy-service-role-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async processRosterFile(
    input: Pick<BulkUploadInput, 'source' | 'entityType'>,
    file: Buffer,
    actor: AuthenticatedUser,
    isWorkbook = false,
  ): Promise<BulkBatchRecord> {
    this.requireEntityImporter(input.entityType, actor);
    let csvContent: string;
    if (isWorkbook) {
      csvContent = await xlsxRosterToCsv(file);
    } else {
      try {
        csvContent = new TextDecoder('utf-8', { fatal: true }).decode(file);
      } catch {
        throw new BadRequestException('BULK_CSV_INVALID');
      }
    }
    const rowCount = parseCsv(csvContent).length;
    if (rowCount === 0) {
      throw new BadRequestException('BULK_CSV_EMPTY');
    }

    const storagePath = `bulk-imports/${actor.id}/${randomUUID()}.csv`;
    if (!this.isTestMode) {
      const { error } = await this.supabase.storage.from('private').upload(storagePath, isWorkbook ? Buffer.from(csvContent) : file, {
        contentType: 'text/csv',
      });
      if (error) throw new ServiceUnavailableException('BULK_STORAGE_UNAVAILABLE');
    }
    return this.registerBulkImport(input, undefined, actor, { path: storagePath, rowCount });
  }

  async processBulkImport(
    input: BulkUploadInput,
    csvContent?: string,
    actor?: AuthenticatedUser,
  ): Promise<BulkBatchRecord> {
    this.requireEntityImporter(input.entityType, actor);
    return this.registerBulkImport(input, csvContent, actor!);
  }

  private async registerBulkImport(
    input: Pick<BulkUploadInput, 'source' | 'entityType'>,
    csvContent: string | undefined,
    actor: AuthenticatedUser,
    storedRoster?: { path: string; rowCount: number },
  ): Promise<BulkBatchRecord> {
    const batchId = randomUUID();
    const now = new Date().toISOString();

    // Resolve batch owner's institution profile server-side (never from CSV)
    let institutionId: string | null = null;
    if (actor && actor.id && !this.isTestMode) {
      try {
        const { data: inst } = await this.supabase
          .from('institution_profiles')
          .select('id')
          .or(`user_id.eq.${actor.id},created_by.eq.${actor.id}`)
          .limit(1)
          .maybeSingle();
        if (inst?.id) {
          institutionId = inst.id;
        }
      } catch {
        // ignore
      }
    }

    // Validated CSV files are carried to the worker by storage reference.
    if (storedRoster) {
      const { path: storagePath, rowCount } = storedRoster;
      if (this.isTestMode) {
        const record: BulkBatchRecord = {
          id: batchId,
          createdBy: actor!.id,
          institutionId,
          source: input.source,
          entityType: input.entityType || 'student',
          totalRows: rowCount,
          processedRows: 0,
          validRows: 0,
          errorRows: 0,
          status: 'queued',
          qstashMessageId: null,
          failureReason: null,
          createdAt: now,
          startedAt: null,
          completedAt: null,
        };
        this.memBatches.set(batchId, record);
        if (this.supabase) {
          try {
            await this.supabase.from('bulk_import_batches').insert({
              id: batchId,
              created_by: actor?.id || null,
              source: input.source,
              entity_type: input.entityType || 'student',
              total_rows: rowCount,
              status: 'queued' as TaskStatus,
              csv_storage_path: storagePath,
              institution_id: institutionId,
            });
          } catch {
            // ignore if offline in mock tests
          }
        }
        await this.queueService.publishBulkImportJob({
          batchId,
          source: input.source,
          entityType: input.entityType,
          storagePath,
          institutionId,
        });
        return record;
      }

      const useDurableOutbox =
        process.env['OUTBOX_DURABLE_DISPATCH'] === 'true' || process.env['OUTBOX_DURABLE_DISPATCH'] === '1';

      if (useDurableOutbox) {
        const { data: outboxId, error: rpcError } = await this.supabase.rpc(
          'rpc_create_bulk_import_with_outbox',
          {
            p_batch_id: batchId,
            p_created_by: actor!.id,
            p_source: input.source,
            p_entity_type: input.entityType || 'student',
            p_total_rows: rowCount,
            p_storage_path: storagePath,
            p_institution_id: institutionId,
          },
        );
        if (rpcError || !outboxId) {
          throw new BadRequestException(`Failed to create batch record: ${rpcError?.message}`);
        }

        try {
          await this.queueService.publishBulkImportJob({
            batchId,
            source: input.source,
            entityType: input.entityType,
            storagePath,
            institutionId,
            jobId: outboxId,
          });
          await this.supabase.rpc('rpc_complete_dispatch_outbox', { p_id: outboxId });
        } catch (err) {
          this.logger.warn(
            `Durable outbox fallback: bulk-import ${batchId} persisted in outbox ${outboxId} after immediate enqueue failure (${err instanceof Error ? err.message : String(err)})`,
          );
        }

        return {
          id: batchId,
          createdBy: actor!.id,
          institutionId,
          source: input.source,
          entityType: input.entityType || 'student',
          totalRows: rowCount,
          processedRows: 0,
          validRows: 0,
          errorRows: 0,
          status: 'queued',
          qstashMessageId: null,
          failureReason: null,
          createdAt: now,
          startedAt: null,
          completedAt: null,
        };
      }

      const { data: batch, error: insertError } = await this.supabase
        .from('bulk_import_batches')
        .insert({
          id: batchId,
          created_by: actor!.id,
          source: input.source,
          entity_type: input.entityType || 'student',
          total_rows: rowCount,
          status: 'queued' as TaskStatus,
          csv_storage_path: storagePath,
          institution_id: institutionId,
        })
        .select()
        .single();

      if (insertError || !batch) {
        throw new BadRequestException(`Failed to create batch record: ${insertError?.message}`);
      }

      await this.enqueuePersistedImport({
        batchId: batch.id,
        source: input.source,
        entityType: input.entityType,
        storagePath,
        institutionId,
      });
      return this.toBatchRecord(batch);
    }

    if (!csvContent || csvContent.trim().length === 0) {
      throw new BadRequestException('BULK_CSV_REQUIRED');
    }

    const records = parseCsv(csvContent);
    if (records.length === 0) {
      throw new BadRequestException('CSV file is empty or has no data rows');
    }

    if (this.isTestMode) {
      let validCount = 0;
      const errors: Array<{ row: number; phone: string; reason: string }> = [];
      const seenContacts = new Set<string>();

      records.forEach((row, idx) => {
        const phone = normalizeIndianPhone(row['phone'] || row['Phone'] || row['mobile'] || row['Mobile']);
        const email = (row['email'] || row['Email'] || '').trim().toLowerCase();
        const contact = phone || email;

        if (!contact) {
          errors.push({ row: idx + 2, phone: row['phone'] || '', reason: 'Invalid Indian 10-digit mobile number format' });
        } else if (seenContacts.has(contact)) {
          errors.push({ row: idx + 2, phone: contact, reason: 'Duplicate mobile number inside file' });
        } else {
          seenContacts.add(contact);
          validCount++;
        }
      });

      const errorCsv =
        errors.length > 0
          ? 'row,phone,reason\n' + errors.map((e) => `${e.row},${e.phone},"${e.reason}"`).join('\n')
          : undefined;

      const record: BulkBatchRecord = {
        id: batchId,
        createdBy: actor!.id,
        source: input.source,
        entityType: input.entityType || 'student',
        totalRows: records.length,
        processedRows: records.length,
        validRows: validCount,
        errorRows: errors.length,
        status: 'completed',
        qstashMessageId: null,
        failureReason: null,
        createdAt: now,
        startedAt: now,
        completedAt: now,
        errorCsvContent: errorCsv,
      };
      this.memBatches.set(batchId, record);

      if (this.supabase) {
        try {
          await this.supabase.from('bulk_import_batches').insert({
            id: batchId,
            created_by: actor?.id || null,
            source: input.source,
            entity_type: input.entityType || 'student',
            total_rows: records.length,
            status: 'queued' as TaskStatus,
            institution_id: institutionId,
          });
        } catch {
          // ignore if offline in mock tests
        }
      }

      await this.queueService.publishBulkImportJob({
        batchId,
        source: input.source,
        entityType: input.entityType,
        csvContent,
        institutionId,
      });

      return record;
    }

    const { data: batch, error: insertError } = await this.supabase
      .from('bulk_import_batches')
      .insert({
        id: batchId,
        created_by: actor!.id,
        source: input.source,
        entity_type: input.entityType || 'student',
        total_rows: records.length,
        status: 'queued' as TaskStatus,
        institution_id: institutionId,
      })
      .select()
      .single();

    if (insertError || !batch) {
      throw new BadRequestException(`Failed to create batch record: ${insertError?.message}`);
    }

    await this.enqueuePersistedImport({
      batchId: batch.id,
      source: input.source,
      entityType: input.entityType,
      csvContent,
      institutionId,
    });

    return this.toBatchRecord(batch);
  }

  private async enqueuePersistedImport(data: Parameters<QueueService['publishBulkImportJob']>[0]): Promise<void> {
    try {
      await this.queueService.publishBulkImportJob(data);
    } catch {
      try {
        const { error } = await this.supabase
          .from('bulk_import_batches')
          .update({ status: 'failed' as TaskStatus, failure_reason: 'QUEUE_UNAVAILABLE' })
          .eq('id', data.batchId)
          .eq('status', 'queued');
        if (error) this.logger.error(`Could not record queue failure for batch ${data.batchId}`);
      } catch {
        this.logger.error(`Could not record queue failure for batch ${data.batchId}`);
      }
      throw new ServiceUnavailableException({ code: 'QUEUE_UNAVAILABLE', batchId: data.batchId });
    }
  }

  async executeImportBatchJob(
    batchId: string,
    payload: { source?: string; entityType?: 'student' | 'employer'; csvContent?: string },
  ): Promise<BulkBatchRecord> {
    if (this.isTestMode) {
      const batch = this.memBatches.get(batchId);
      if (batch) {
        batch.status = 'completed';
        batch.processedRows = batch.totalRows;
        batch.validRows = batch.totalRows;
        return batch;
      }
      const rowCount = payload.csvContent ? parseCsv(payload.csvContent).length : 10;
      const record: BulkBatchRecord = {
        id: batchId,
        source: payload.source || 'Test Source',
        entityType: payload.entityType || 'student',
        totalRows: rowCount,
        processedRows: rowCount,
        validRows: rowCount,
        errorRows: 0,
        status: 'completed',
        qstashMessageId: 'msg_test',
        failureReason: null,
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      };
      this.memBatches.set(batchId, record);
      return record;
    }

    const { data: batch, error } = await this.supabase
      .from('bulk_import_batches')
      .select('*')
      .eq('id', batchId)
      .single();

    if (error || !batch) {
      throw new NotFoundException('Batch not found');
    }

    return this.toBatchRecord(batch);
  }

  async getBatchStatus(batchId: string, actor?: AuthenticatedUser): Promise<BulkBatchRecord> {
    if (this.isTestMode) {
      const batch = this.memBatches.get(batchId);
      if (!batch) {
        throw new NotFoundException('BULK_NOT_FOUND');
      }
      this.assertOwner(batch.createdBy, batch.entityType, actor);
      return batch;
    }

    const { data, error } = await this.supabase
      .from('bulk_import_batches')
      .select('*')
      .eq('id', batchId)
      .single();

    if (error || !data) {
      throw new NotFoundException('BULK_NOT_FOUND');
    }

    this.assertOwner(data.created_by, data.entity_type, actor);
    return this.toBatchRecord(data);
  }

  async getBatchErrorCsv(batchId: string, actor?: AuthenticatedUser): Promise<string> {
    await this.getBatchStatus(batchId, actor);

    let csvContent = 'row,phone,reason\n';
    if (this.isTestMode) {
      const batch = this.memBatches.get(batchId);
      csvContent = batch?.errorCsvContent || 'row,phone,reason\n';
    } else {
      const { data: batch } = await this.supabase
        .from('bulk_import_batches')
        .select('error_csv_storage_path')
        .eq('id', batchId)
        .single();

      if (batch?.error_csv_storage_path) {
        const { data: fileData } = await this.supabase.storage.from('private').download(batch.error_csv_storage_path);
        if (fileData) {
          csvContent = await fileData.text();
        }
      }
    }

    const lines = (csvContent || '').split('\n').filter((l) => l.trim().length > 0);
    const errorRowCount = Math.max(0, lines.length - 1);
    if (this.auditLogRepo && actor?.id) {
      try {
        await this.auditLogRepo.append({
          id: randomUUID(),
          actor_id: actor.id,
          action: 'BULK_ERROR_REPORT_DOWNLOADED',
          meta: {
            batchId,
            errorRowCount,
          },
          created_at: new Date().toISOString(),
        });
      } catch (err) {
        this.logger.error('Failed to write audit log for bulk error report download', err);
        throw new ServiceUnavailableException('Audit logging unavailable for PII export');
      }
    }

    return csvContent;
  }

  async previewInviteWave(
    input: InviteWaveInput,
    actor?: AuthenticatedUser,
  ): Promise<{ waveSize: number; costPerSmsInr: number; totalCostInr: number; channel?: 'email' }> {
    this.requireImporter(actor);
    const batch = await this.getBatchStatus(input.batchId, actor);
    if (input.channel === 'email' && batch.entityType !== 'student') {
      throw new BadRequestException({ code: 'EMAIL_STUDENT_BATCH_REQUIRED' });
    }
    if (batch.status !== 'completed') {
      throw new BadRequestException({ code: 'BULK_BATCH_NOT_READY' });
    }
    let pendingCount = 0;
    if (!this.isTestMode) {
      const pending = this.supabase
        .from('invitations')
        .select('id', { count: 'exact', head: true })
        .eq('batch_id', input.batchId)
        .eq('status', 'pending');
      const { count, error } = input.channel === 'email'
        ? await pending.or('and(phone.is.null,email.not.is.null)')
        : await pending.not('phone', 'is', null);

      if (error) {
        throw new BadRequestException('Failed to check available pending invitations');
      }
      pendingCount = count ?? 0;
    } else {
      pendingCount = batch.validRows || 0;
    }

    if (!this.isTestMode && input.waveSize > pendingCount && !input.upTo) {
      throw new BadRequestException({
        code: 'WAVE_SIZE_EXCEEDS_AVAILABLE',
        message: `Requested wave size ${input.waveSize} exceeds available pending candidates (${pendingCount})`,
      });
    }
    const waveSize = input.upTo ? Math.min(input.waveSize, pendingCount) : input.waveSize;
    if (waveSize === 0) throw new BadRequestException({ code: 'NO_PENDING_INVITATIONS_FOR_CHANNEL' });
    const costPerSmsInr = input.channel === 'email' ? 0 : input.costPerSmsInr;
    return {
      waveSize,
      costPerSmsInr,
      totalCostInr: Number((waveSize * costPerSmsInr).toFixed(2)),
      ...(input.channel === 'email' ? { channel: 'email' as const } : {}),
    };
  }

  async scheduleInviteWave(
    input: InviteWaveInput,
    _delaySeconds = 0,
    actor?: AuthenticatedUser,
  ): Promise<InviteWaveRecord> {
    const preview = await this.previewInviteWave(input, actor);
    const waveId = randomUUID();
    const now = new Date().toISOString();

    let wave: Record<string, unknown> | null = null;
    const useDurableOutbox =
      process.env['OUTBOX_DURABLE_DISPATCH'] === 'true' || process.env['OUTBOX_DURABLE_DISPATCH'] === '1';

    if (!this.isTestMode && useDurableOutbox) {
      const waveInput = { p_wave_id: waveId, p_created_by: actor!.id, p_batch_id: input.batchId, p_wave_size: preview.waveSize };
      const { data: outboxId, error: rpcError } = await (preview.channel === 'email'
        ? this.supabase.rpc('rpc_create_email_invite_wave_with_outbox', waveInput)
        : this.supabase.rpc('rpc_create_invite_wave_with_outbox', {
          ...waveInput, p_cost_per_sms_inr: preview.costPerSmsInr, p_total_cost_inr: preview.totalCostInr,
        }));
      if (rpcError || !outboxId) {
        throw new BadRequestException(`Failed to create wave record: ${rpcError?.message}`);
      }

      try {
        await this.queueService.publishInviteWaveJob({
          waveId,
          batchId: input.batchId,
          waveSize: preview.waveSize,
          costPerSmsInr: preview.costPerSmsInr,
          jobId: outboxId,
        });
        await this.supabase.rpc('rpc_complete_dispatch_outbox', { p_id: outboxId });
      } catch (err) {
        this.logger.warn(
          `Durable outbox fallback: invite-wave ${waveId} persisted in outbox ${outboxId} after immediate enqueue failure (${err instanceof Error ? err.message : String(err)})`,
        );
      }

      return {
        id: waveId,
        createdBy: actor!.id,
        batchId: input.batchId,
        ...preview,
        sentCount: 0,
        failedCount: 0,
        status: 'dispatched',
        createdAt: now,
      };
    }

    if (!this.isTestMode) {
      const { data: storedWave, error: insertError } = await this.supabase
        .from('invite_waves')
        .insert({
          id: waveId,
          created_by: actor!.id,
          batch_id: input.batchId,
          wave_size: preview.waveSize,
          cost_per_sms_inr: preview.costPerSmsInr,
          total_cost_inr: preview.totalCostInr,
          ...(preview.channel ? { channel: preview.channel } : {}),
          status: 'dispatched' as TaskStatus,
        })
        .select()
        .single();

      if (insertError || !storedWave) {
        throw new BadRequestException(`Failed to create wave record: ${insertError?.message}`);
      }

      wave = storedWave;
    }

    // BullMQ is the single source of truth for the 50k pipeline (Drop QStash duplicate invocation)
    try {
      await this.queueService.publishInviteWaveJob({
        waveId,
        batchId: input.batchId,
        waveSize: preview.waveSize,
        costPerSmsInr: preview.costPerSmsInr,
      });
    } catch (queueErr) {
      this.logger.error(`Failed to publish invite wave job for wave ${waveId}`, queueErr);
      if (!this.isTestMode) {
        await this.supabase
          .from('invite_waves')
          .update({ status: 'failed' as TaskStatus, updated_at: new Date().toISOString() })
          .eq('id', waveId);
      } else {
        const memWave = this.memWaves.get(waveId);
        if (memWave) {
          memWave.status = 'failed';
        }
      }
      throw new ServiceUnavailableException('Failed to schedule invite wave in queue');
    }

    if (this.isTestMode) {
      const record: InviteWaveRecord = {
        id: waveId,
        createdBy: actor!.id,
        batchId: input.batchId,
        ...preview,
        status: 'dispatched',
        sentCount: 0,
        failedCount: 0,
        qstashMessageId: null,
        createdAt: now,
      };
      this.memWaves.set(waveId, record);
      return record;
    }

    return this.toWaveRecord(wave!);
  }

  async executeInviteWaveJob(waveId: string): Promise<InviteWaveRecord> {
    if (this.isTestMode) {
      let wave = this.memWaves.get(waveId);
      if (!wave) {
        wave = {
          id: waveId,
          batchId: 'batch_test',
          waveSize: 100,
          costPerSmsInr: 0.2,
          totalCostInr: 20,
          status: 'dispatched' as TaskStatus,
          sentCount: 0,
          failedCount: 0,
          qstashMessageId: 'msg_test',
          createdAt: new Date().toISOString(),
        };
        this.memWaves.set(waveId, wave);
      }
      if (wave.status !== 'dispatched') {
        return wave;
      }
      wave.status = 'completed';
      wave.sentCount = wave.waveSize;
      this.memWaves.set(waveId, wave);
      return wave;
    }

    const { data: wave, error } = await this.supabase
      .from('invite_waves')
      .select('*')
      .eq('id', waveId)
      .single();

    if (error || !wave) {
      throw new NotFoundException('Invite wave not found');
    }

    if (wave.status !== 'dispatched') {
      console.log(`[Invite Wave Job] Wave ${waveId} is ${wave.status} (expected 'dispatched'). Skipping duplicate dispatch.`);
      return this.toWaveRecord(wave);
    }

    await this.queueService.publishInviteWaveJob({
      waveId: wave.id,
      batchId: wave.batch_id,
      waveSize: wave.wave_size,
      costPerSmsInr: Number(wave.cost_per_sms_inr ?? 0.2),
    });

    return this.toWaveRecord(wave);
  }

  async updateWaveStatus(
    waveId: string,
    action: 'pause' | 'resume' | 'cancel',
    actor?: AuthenticatedUser,
  ): Promise<InviteWaveRecord> {
    this.requireImporter(actor);
    const waveBatch = this.isTestMode
      ? this.memWaves.get(waveId)?.batchId
      : (await this.supabase.from('invite_waves').select('batch_id').eq('id', waveId).single()).data?.batch_id;
    if (!waveBatch) throw new NotFoundException('BULK_NOT_FOUND');
    await this.getBatchStatus(waveBatch, actor);

    if (this.isTestMode) {
      let wave = this.memWaves.get(waveId);
      if (!wave) {
        wave = {
          id: waveId,
          createdBy: actor!.id,
          batchId: waveBatch,
          waveSize: 100,
          costPerSmsInr: 0.2,
          totalCostInr: 20,
          status: 'dispatched' as TaskStatus,
          sentCount: 0,
          failedCount: 0,
          qstashMessageId: null,
          createdAt: new Date().toISOString(),
        };
        this.memWaves.set(waveId, wave);
      }
      if (action === 'cancel') wave.status = 'failed';
      if (action === 'pause') wave.status = 'queued';
      if (action === 'resume') {
        if (wave.status !== 'queued') {
          throw new BadRequestException({ code: 'WAVE_NOT_QUEUED', message: 'Only queued waves can be resumed' });
        }
        wave.status = 'dispatched';
        this.memWaves.set(waveId, wave);
        try {
          await this.queueService.publishInviteWaveJob({
            waveId: wave.id,
            batchId: wave.batchId,
            waveSize: wave.waveSize,
            costPerSmsInr: wave.costPerSmsInr,
          });
        } catch {
          wave.status = 'queued';
          this.memWaves.set(waveId, wave);
          throw new ServiceUnavailableException('Service temporarily unavailable: failed to publish resume job');
        }
      }
      this.memWaves.set(waveId, wave);
      return wave;
    }

    if (action === 'resume') {
      const { data: updatedWave, error: updateErr } = await this.supabase
        .from('invite_waves')
        .update({ status: 'dispatched' })
        .eq('id', waveId)
        .eq('status', 'queued')
        .select('*')
        .maybeSingle();

      if (updateErr) {
        throw new BadRequestException('Failed to resume wave');
      }
      if (!updatedWave) {
        throw new BadRequestException({ code: 'WAVE_NOT_QUEUED', message: 'Only queued waves can be resumed' });
      }

      try {
        await this.queueService.publishInviteWaveJob({
          waveId: updatedWave.id,
          batchId: updatedWave.batch_id,
          waveSize: updatedWave.wave_size,
          costPerSmsInr: Number(updatedWave.cost_per_sms_inr ?? 0.2),
        });
      } catch {
        await this.supabase
          .from('invite_waves')
          .update({ status: 'queued' })
          .eq('id', waveId);
        throw new ServiceUnavailableException('Service temporarily unavailable: failed to publish resume job');
      }

      return this.toWaveRecord(updatedWave);
    }

    const { data: wave, error } = await this.supabase
      .from('invite_waves')
      .select('*')
      .eq('id', waveId)
      .single();

    if (error || !wave) {
      throw new NotFoundException('Invite wave not found');
    }

    let newStatus: TaskStatus = wave.status;
    if (action === 'cancel') {
      newStatus = 'failed';
      if (wave.qstash_message_id) {
        try {
          await this.qstashService.cancelMessage(wave.qstash_message_id);
        } catch {
          // ignore
        }
      }
    } else if (action === 'pause') {
      newStatus = 'queued';
    }

    await this.supabase
      .from('invite_waves')
      .update({ status: newStatus })
      .eq('id', waveId);

    return this.toWaveRecord({ ...wave, status: newStatus });
  }

  async getLaunchMetrics(): Promise<{
    summary: { registered: number; invited: number; activated: number; profileComplete: number; jobsPosted: number };
    bySource: Record<string, { total: number; invited: number; activated: number }>;
  }> {
    if (this.isTestMode) {
      return {
        summary: { registered: 20, invited: 12, activated: 8, profileComplete: 5, jobsPosted: 2 },
        bySource: { 'MSME Department MP': { total: 12, invited: 8, activated: 4 } },
      };
    }

    const { count: totalRegistered } = await this.supabase.from('users').select('*', { count: 'exact', head: true });
    const { count: invitedCount } = await this.supabase.from('users').select('*', { count: 'exact', head: true }).eq('status', 'invited');
    const { count: activeCount } = await this.supabase.from('users').select('*', { count: 'exact', head: true }).eq('status', 'active');
    const { count: jobsCount } = await this.supabase.from('jobs').select('*', { count: 'exact', head: true });
    const { count: profileCount } = await this.supabase.from('job_seeker_profiles').select('*', { count: 'exact', head: true });

    return {
      summary: {
        registered: totalRegistered || 0,
        invited: invitedCount || 0,
        activated: activeCount || 0,
        profileComplete: profileCount || 0,
        jobsPosted: jobsCount || 0,
      },
      bySource: {},
    };
  }

  async getQueueStatus(): Promise<{
    provider: string;
    status: 'healthy' | 'degraded' | 'unavailable';
    queues: Array<{ name: string; waiting: number; active: number; completed: number; failed: number; delayed?: number; status?: string; error?: string }>;
    uiUrl?: string;
  }> {
    try {
      const liveMetrics = await this.queueService.getLiveQueueMetrics();
      if (!this.isTestMode && liveMetrics.status === 'unavailable') {
        throw new ServiceUnavailableException({ code: 'QUEUE_UNAVAILABLE' });
      }
      return {
        provider: 'bullmq',
        status: liveMetrics.status,
        queues: liveMetrics.queues,
        uiUrl: '/admin/queues/ui',
      };
    } catch (err) {
      if (this.isTestMode) {
        return {
          provider: 'bullmq',
          status: 'degraded',
          queues: [
            { name: 'bulk-import', waiting: 0, active: 0, completed: this.memBatches.size, failed: 0 },
            { name: 'invite-wave', waiting: 0, active: 0, completed: this.memWaves.size, failed: 0 },
            { name: 'pdf-generator', waiting: 0, active: 0, completed: 0, failed: 0 },
          ],
          uiUrl: '/admin/queues/ui',
        };
      }
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      throw new ServiceUnavailableException({ code: 'QUEUE_UNAVAILABLE' });
    }
  }

  private requireEntityImporter(entityType: BulkUploadInput['entityType'], actor?: AuthenticatedUser): void {
    this.requireImporter(actor);
    if (actor!.role !== 'admin' && entityType !== (actor!.role === 'intermediary' ? 'student' : 'employer')) {
      throw new ForbiddenException('BULK_ENTITY_FORBIDDEN');
    }
  }

  private requireImporter(actor?: AuthenticatedUser): void {
    if (!actor?.id || !['admin', 'intermediary', 'msme_admin'].includes(actor.role)) {
      throw new ForbiddenException('BULK_ROLE_FORBIDDEN');
    }
    const ctx = createActorAuthorizationContext(actor.id, actor.role);
    requirePermission(ctx, 'bulk:write');
  }

  private assertOwner(createdBy: string | null | undefined, entityType: string | null, actor?: AuthenticatedUser): void {
    this.requireImporter(actor);
    if ((actor!.role !== 'admin' && createdBy !== actor!.id) ||
      (actor!.role === 'msme_admin' && entityType !== 'employer')) {
      throw new NotFoundException('BULK_NOT_FOUND');
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toBatchRecord(row: any, statusOverride?: TaskStatus, messageIdOverride?: string): BulkBatchRecord {
    return {
      id: row.id,
      createdBy: row.created_by,
      institutionId: row.institution_id || null,
      source: row.source,
      entityType: row.entity_type,
      totalRows: row.total_rows,
      processedRows: row.processed_rows || 0,
      validRows: row.valid_rows || 0,
      errorRows: row.error_rows || 0,
      status: statusOverride || row.status,
      qstashMessageId: messageIdOverride || row.qstash_message_id || null,
      failureReason: row.failure_reason || null,
      createdAt: row.created_at,
      startedAt: row.started_at || null,
      completedAt: row.completed_at || null,
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toWaveRecord(row: any): InviteWaveRecord {
    return {
      id: row.id,
      createdBy: row.created_by,
      batchId: row.batch_id,
      waveSize: row.wave_size,
      costPerSmsInr: Number(row.cost_per_sms_inr),
      ...(row.channel === 'email' ? { channel: 'email' as const } : {}),
      totalCostInr: Number(row.total_cost_inr),
      status: row.status,
      sentCount: row.sent_count || 0,
      failedCount: row.failed_count || 0,
      qstashMessageId: row.qstash_message_id || null,
      createdAt: row.created_at,
    };
  }
}
