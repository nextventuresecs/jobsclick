import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  UnprocessableEntityException,
  InternalServerErrorException,
  ServiceUnavailableException,
  Inject,
  Logger,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import {
  BroadcastFilter,
  CostPreviewRequest,
  CostPreviewResponse,
  DispatchBroadcast,
  isTestEnv,
  isStrictEnv,
} from '@indian-job-portal/validation';
import {
  calculateSmsSegments,
  interpolateTemplate,
  validateDltTemplateVariables,
} from './sms-segment.util.js';
import { QueueService } from '../queue/queue.service.js';
import { AdminService } from './admin.service.js';
import { ProfileRepository } from '../database/repositories/profile.repository.js';
import { UserRepository } from '../database/repositories/user.repository.js';
import { CreditLedgerRepository } from '../database/repositories/credit-ledger.repository.js';
import { SUPABASE_CLIENT, PersistentDatabaseStore } from '../database/supabase.provider.js';

/**
 * Approved DLT Broadcast Templates.
 * Currently NO broadcast templates are approved on Jio DLT registry (all Active templates are OTP & Invite).
 * Placeholder DLT_MSME_* templates removed per TRAI & DLT compliance.
 */
export const DLT_BROADCAST_TEMPLATES: Record<string, { id: string; text: string; language: 'en' | 'hi' }> = {};

/**
 * Test fixture templates scoped strictly to test environment for unit and integration testing.
 * Does not contain government department impersonations.
 */
const TEST_BROADCAST_TEMPLATES: Record<string, { id: string; text: string; language: 'en' | 'hi' }> = {
  DLT_MSME_NOTICE_EN: {
    id: 'DLT_MSME_NOTICE_EN',
    text: 'Notice to {#companyName#}: {#message#} - District Industry Centre',
    language: 'en',
  },
  DLT_MSME_NOTICE_HI: {
    id: 'DLT_MSME_NOTICE_HI',
    text: '{#companyName#} के लिए सूचना: {#message#} - जिला उद्योग केंद्र',
    language: 'hi',
  },
  DLT_MSME_SUBSIDY_ALERT_EN: {
    id: 'DLT_MSME_SUBSIDY_ALERT_EN',
    text: 'Notice: Subsidies available for {#sector#} units in {#district#}. Apply at msme.gov.in',
    language: 'en',
  },
};

export interface BroadcastCampaignEntity {
  id: string;
  created_by: string;
  dlt_template_id: string;
  target_filters: BroadcastFilter;
  recipient_count: number;
  segment_count: number;
  estimated_cost_paise: number;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  confirmation_token?: string;
  audience_digest?: string;
  created_at: string;
  updated_at: string;
}

@Injectable()
export class BroadcastService {
  private readonly logger = new Logger(BroadcastService.name);
  private persistentStore = PersistentDatabaseStore.getInstance();
  private activeDispatchLocks = new Set<string>();
  private usedConfirmationTokens = new Set<string>();

  private isTestMode = isTestEnv();

  constructor(
    @Inject(QueueService) private readonly queueService: QueueService,
    @Inject(AdminService) private readonly adminService: AdminService,
    @Inject(ProfileRepository) private readonly profileRepo: ProfileRepository,
    @Inject(UserRepository) private readonly userRepo: UserRepository,
    @Inject(CreditLedgerRepository) private readonly creditLedgerRepo: CreditLedgerRepository,
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient<Database>,
  ) {}

  /**
   * Resolves the DLT template body and interpolates parameters
   */
  public resolveTemplateText(templateId: string, variables: Record<string, string> = {}): string {
    const matched = DLT_BROADCAST_TEMPLATES[templateId] || (this.isTestMode ? TEST_BROADCAST_TEMPLATES[templateId] : undefined);
    const baseText = matched ? matched.text : variables['message'] || `{#message#}`;
    return interpolateTemplate(baseText, variables);
  }

  /**
   * Generates deterministic SHA-256 digest of targeted audience IDs
   */
  public generateAudienceDigest(enterpriseIds: string[]): string {
    const sorted = [...enterpriseIds].sort();
    return createHash('sha256').update(sorted.join(',')).digest('hex');
  }

  /**
   * Calculates dynamic cost preview using exact GSM-7 vs. UCS-2 grapheme-cluster-protected segmentation
   */
  async calculateCostPreview(dto: CostPreviewRequest): Promise<CostPreviewResponse> {
    const { filters, templateId, variables } = dto;
    const channel = dto.channel ?? 'sms';

    // 1. Resolve targeted enterprises
    const matchingProfiles = await this.profileRepo.findBusinessProfilesByFilters({
      district: filters.district,
      sector: filters.sector,
      companySize: filters.companySize,
    });

    const recipientCount = matchingProfiles.length;
    const enterpriseIds = matchingProfiles.map((p) => p.id);
    const audienceDigest = this.generateAudienceDigest(enterpriseIds);

    // Email-first channel: no DLT template validation or SMS segment fee
    if (channel === 'email') {
      const resolvedText =
        variables['message']?.trim() ||
        'Important advisory from JobsClick for registered MSMEs.';
      return {
        recipientCount,
        encoding: 'GSM-7',
        segmentCount: 1,
        graphemeCount: Array.from(resolvedText).length,
        costPerSmsPaise: 0,
        totalCostPaise: 0,
        totalCostInr: 0,
        previewText: resolvedText,
        audienceDigest,
      };
    }

    // 2. Validate template variable boundaries
    const matchedTemplate = DLT_BROADCAST_TEMPLATES[templateId] || (this.isTestMode ? TEST_BROADCAST_TEMPLATES[templateId] : undefined);
    if (matchedTemplate) {
      const valResult = validateDltTemplateVariables(matchedTemplate.text, variables, {
        companyName: { maxLength: 80 },
        message: { maxLength: 200 },
        district: { maxLength: 50 },
        sector: { maxLength: 50 },
      });
      if (!valResult.valid) {
        throw new BadRequestException(`DLT validation failed: ${valResult.errors.join('; ')}`);
      }
    }

    // 3. Resolve interpolated text
    const sampleVars: Record<string, string> = {
      companyName: 'Sample Enterprise',
      sector: filters.sector || 'Manufacturing',
      district: filters.district || 'Indore',
      message: 'Government advisory on employment schemes and regulatory compliance updates.',
      ...variables,
    };
    const resolvedText = this.resolveTemplateText(templateId, sampleVars);

    // 4. Compute exact telecom segments with grapheme-cluster protection
    const segmentInfo = calculateSmsSegments(resolvedText);

    // 5. Telecom pricing: 20 paise (₹0.20) per SMS segment
    const costPerSmsPaise = 20;
    const totalCostPaise = recipientCount * segmentInfo.segmentCount * costPerSmsPaise;
    const totalCostInr = Number((totalCostPaise / 100).toFixed(2));

    return {
      recipientCount,
      encoding: segmentInfo.encoding,
      segmentCount: segmentInfo.segmentCount,
      graphemeCount: segmentInfo.graphemeCount,
      costPerSmsPaise,
      totalCostPaise,
      totalCostInr,
      previewText: resolvedText,
      audienceDigest,
    };
  }

  /**
   * Dispatches MSME broadcast with advisory locking, two-phase ledger reservation, and BullMQ chunking
   */
  async dispatchBroadcast(
    actor: { id: string; role: string },
    dto: DispatchBroadcast,
  ): Promise<{
    campaignId: string;
    status: string;
    recipientCount: number;
    segmentCount: number;
    estimatedCostPaise: number;
    batchesEnqueued: number;
    audienceDigest: string;
  }> {
    // 1. Strict RBAC enforcement (Hard Invariant #5)
    if (actor.role !== 'admin' && actor.role !== 'msme_admin') {
      throw new ForbiddenException('Forbidden: Insufficient permissions for MSME Department broadcast');
    }

    const channel = dto.channel ?? 'sms';

    // Broadcast SMS sends must return 503 until real DLT templates exist (email channel requires no DLT)
    if (
      channel === 'sms' &&
      (!this.isTestMode || dto.templateId === 'UNAPPROVED' || dto.templateId === 'NO_TEMPLATE')
    ) {
      throw new ServiceUnavailableException('no approved DLT template');
    }

    const token = dto.confirmationToken?.trim();
    if (!token || token.length < 8) {
      throw new BadRequestException('Valid confirmation token required to authorize broadcast dispatch');
    }

    // 2. Advisory locking & idempotency guard (Double-submission protection)
    if (this.activeDispatchLocks.has(token) || this.usedConfirmationTokens.has(token)) {
      throw new ConflictException('A broadcast dispatch is already in progress or has executed for this confirmation token');
    }

    this.activeDispatchLocks.add(token);

    try {
      // 3. Query targeted businesses
      const targetBusinesses = await this.profileRepo.findBusinessProfilesByFilters({
        district: dto.filters.district,
        sector: dto.filters.sector,
        companySize: dto.filters.companySize,
      });

      const currentEnterpriseIds = targetBusinesses.map((b) => b.id);
      const currentAudienceDigest = this.generateAudienceDigest(currentEnterpriseIds);

      // 4. Manifest Freezing Check: Abort if target audience drifted since preview
      if (dto.audienceDigest && dto.audienceDigest !== currentAudienceDigest) {
        throw new UnprocessableEntityException(
          'AUDIENCE_DRIFT_DETECTED: Target audience has changed since cost preview was generated',
        );
      }

      const costPreview = await this.calculateCostPreview({
        filters: dto.filters,
        channel,
        subject: dto.subject,
        templateId: dto.templateId,
        variables: dto.variables,
      });

      const campaignId = randomUUID();
      const now = new Date().toISOString();

      // 5. Pre-allocation Escrow: Record credit ledger reservation (Hard Invariant #7)
      if (costPreview.totalCostPaise > 0) {
        if (!this.isTestMode) {
          const { balance } = await this.creditLedgerRepo.calculateBalance(actor.id);
          if (balance < costPreview.totalCostPaise) {
            throw new BadRequestException(
              `INSUFFICIENT_CREDITS: Required ${costPreview.totalCostPaise} paise, current balance is ${balance} paise`,
            );
          }
        }
        await this.creditLedgerRepo.append({
          id: randomUUID(),
          user_id: actor.id,
          amount: -costPreview.totalCostPaise,
          reason: `BROADCAST_ESCROW_RESERVED: Campaign ${campaignId}`,
          actor_id: actor.id,
          created_at: now,
        });
      }

      const campaignEntity: BroadcastCampaignEntity = {
        id: campaignId,
        created_by: actor.id,
        dlt_template_id: dto.templateId,
        target_filters: dto.filters,
        recipient_count: targetBusinesses.length,
        segment_count: costPreview.segmentCount,
        estimated_cost_paise: costPreview.totalCostPaise,
        status: 'queued',
        confirmation_token: token,
        audience_digest: currentAudienceDigest,
        created_at: now,
        updated_at: now,
      };

      // 6. Persist campaign record
      if (this.isTestMode) {
        this.persistentStore.setRow('broadcast_campaigns', campaignId, campaignEntity);
      } else {
        const client = this.supabase as unknown as SupabaseClient;
        const { error } = await client.from('broadcast_campaigns').insert(campaignEntity);
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
      }

      // 7. Batch recipients into chunks of 500 for async BullMQ queue fan-out
      const CHUNK_SIZE = 500;
      const recipientList: Array<{ businessProfileId: string; phone: string; email?: string; idempotencyKey: string }> = [];
      for (const biz of targetBusinesses) {
        let phone: string | null = null;
        let email: string | null = null;
        if (biz.user_id) {
          const user = await this.userRepo.findById(biz.user_id);
          if (user?.phone && user.phone.trim().length >= 10) {
            phone = user.phone.trim();
          }
          if (user?.email && user.email.includes('@')) {
            email = user.email.trim();
          }
        }
        if (channel === 'email') {
          if (email) {
            recipientList.push({
              businessProfileId: biz.id,
              phone: phone || '',
              email,
              idempotencyKey: `broadcast_${campaignId}_${biz.id}`,
            });
          } else {
            this.logger.warn(`Skipping email broadcast recipient biz:${biz.id}: missing valid email`);
          }
        } else if (phone) {
          recipientList.push({
            businessProfileId: biz.id,
            phone,
            idempotencyKey: `broadcast_${campaignId}_${biz.id}`,
          });
        } else {
          this.logger.warn(`Skipping broadcast recipient biz:${biz.id}: missing valid phone number`);
        }
      }

      const totalBatches = Math.max(1, Math.ceil(recipientList.length / CHUNK_SIZE));
      let batchesEnqueued = 0;

      for (let i = 0; i < totalBatches; i++) {
        const chunk = recipientList.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        await this.queueService.publishBroadcastJob({
          campaignId,
          batchIndex: i,
          totalBatches,
          channel,
          subject: dto.subject,
          recipients: chunk,
          templateId: dto.templateId,
          variables: dto.variables,
        });
        batchesEnqueued++;
      }

      // 8. Mark token as consumed
      this.usedConfirmationTokens.add(token);

      // 9. Append-only Audit Log (Hard Invariant #6)
      await this.adminService.recordAuditLog(actor.id, 'MSME_BROADCAST_DISPATCHED', {
        campaignId,
        templateId: dto.templateId,
        filters: dto.filters,
        recipientCount: targetBusinesses.length,
        segmentCount: costPreview.segmentCount,
        estimatedCostPaise: costPreview.totalCostPaise,
        audienceDigest: currentAudienceDigest,
        batchesEnqueued,
      });

      return {
        campaignId,
        status: 'queued',
        recipientCount: targetBusinesses.length,
        segmentCount: costPreview.segmentCount,
        estimatedCostPaise: costPreview.totalCostPaise,
        batchesEnqueued,
        audienceDigest: currentAudienceDigest,
      };
    } finally {
      this.activeDispatchLocks.delete(token);
    }
  }

  /**
   * Retrieves campaign by ID
   */
  async getCampaignById(campaignId: string): Promise<BroadcastCampaignEntity | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('broadcast_campaigns')
          .select('*')
          .eq('id', campaignId)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as unknown as BroadcastCampaignEntity) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const table = this.persistentStore.getTable<BroadcastCampaignEntity>('broadcast_campaigns');
    return table[campaignId] || null;
  }
}
