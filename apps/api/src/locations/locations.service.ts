import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  DistrictRow,
  GeoImportRunRow,
  LocationSubmissionRow,
  StateRow,
} from '@indian-job-portal/database';
import type {
  LocationDistrict,
  LocationPincodeResponse,
  LocationState,
  LocationSubmissionStatus,
  ReviewLocationSubmissionInput,
  SubmitCustomLocationInput,
} from '@indian-job-portal/validation';
import { AuditLogRepository } from '../database/repositories/audit-log.repository.js';
import { LocationRepository } from '../database/repositories/location.repository.js';
import { CacheService } from '../cache/cache.service.js';
import { CacheInvalidationService } from '../cache/cache-invalidation.service.js';
import { buildCacheKey } from '../cache/cache.keys.js';

const LOCATION_TTL_SECONDS = 86_400; // 24h for static LGD/gazette reference data
const L1_TTL_MS = 300_000; // 5m short in-process L1 TTL
const L1_MAX_ENTRIES = 512; // Bounded tiny L1 (< ~1 MB)

function mapState(row: StateRow): LocationState {
  return {
    lgdCode: row.lgd_code,
    nameEn: row.name_en,
    nameHi: row.name_hi ?? null,
    isUt: row.is_ut,
  };
}

function mapDistrict(row: DistrictRow): LocationDistrict {
  return {
    id: row.id,
    lgdCode: row.lgd_code ?? null,
    stateCode: row.state_code,
    nameEn: row.name_en,
    nameHi: row.name_hi ?? null,
    isActive: row.is_active,
    source: row.source,
  };
}

@Injectable()
export class LocationsService {
  private readonly l1 = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(
    @Inject(LocationRepository) private readonly locationRepository: LocationRepository,
    @Optional() @Inject(CacheService) private readonly cacheService?: CacheService,
    @Optional() @Inject(CacheInvalidationService) private readonly invalidation?: CacheInvalidationService,
    @Optional() @Inject(AuditLogRepository) private readonly auditLogRepo?: AuditLogRepository,
  ) {}

  private isCacheActive(): boolean {
    return Boolean(this.cacheService?.isDomainEnabled('CACHE_REFERENCE_ENABLED'));
  }

  private getL1<T>(key: string): T | null {
    if (!this.isCacheActive()) return null;
    const entry = this.l1.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.l1.delete(key);
      return null;
    }
    // LRU touch
    this.l1.delete(key);
    this.l1.set(key, entry);
    return entry.value as T;
  }

  private setL1<T>(key: string, value: T): void {
    if (!this.isCacheActive()) return;
    if (this.l1.size >= L1_MAX_ENTRIES && !this.l1.has(key)) {
      const oldestKey = this.l1.keys().next().value;
      if (oldestKey !== undefined) {
        this.l1.delete(oldestKey);
      }
    }
    this.l1.set(key, { value, expiresAt: Date.now() + L1_TTL_MS });
  }

  private async readThrough<T>(id: string, loader: () => Promise<T>): Promise<T> {
    if (!this.cacheService || !this.cacheService.isDomainEnabled('CACHE_REFERENCE_ENABLED')) {
      return loader();
    }

    const ns = this.invalidation ? await this.invalidation.getNamespaceVersion('loc') : 1;
    const key = buildCacheKey({ domain: 'loc', version: ns, id });

    const l1Hit = this.getL1<T>(key);
    if (l1Hit !== null) {
      return l1Hit;
    }

    const value = this.invalidation
      ? await this.invalidation.getOrSetVersioned('loc', () => id, LOCATION_TTL_SECONDS, loader)
      : await this.cacheService.getOrSet(key, LOCATION_TTL_SECONDS, loader);

    this.setL1(key, value);
    return value;
  }

  async getStates(): Promise<{ states: LocationState[] }> {
    const result = await this.readThrough('states', async () => {
      const rows = await this.locationRepository.findAllStates();
      return { states: rows.map(mapState) };
    });
    // An unseeded roster must recover on the next read, even with a warm cache.
    if (!result.states.length) await this.invalidateReferenceCache({ states: true });
    return result;
  }

  async getDistricts(stateCode: number): Promise<{ districts: LocationDistrict[] }> {
    const result = await this.readThrough(`dist:${stateCode}`, async () => {
      const rows = await this.locationRepository.findDistrictsByState(stateCode);
      return { districts: rows.map(mapDistrict) };
    });
    if (!result.districts.length) await this.invalidateReferenceCache({ stateCode });
    return result;
  }

  async lookupPincode(pincode: string): Promise<LocationPincodeResponse> {
    return this.readThrough(`pin:${pincode}`, async () => {
      const row = await this.locationRepository.findPincode(pincode);
      if (!row) {
        throw new NotFoundException('PINCODE_NOT_FOUND');
      }

      const candidateIds = row.candidate_district_ids ?? [];
      const [stateRow, primaryDistrictRow, candidateRows] = await Promise.all([
        row.state_code !== null ? this.locationRepository.findStateByCode(row.state_code) : Promise.resolve(null),
        !row.ambiguous && row.district_id
          ? this.locationRepository.findDistrictById(row.district_id)
          : Promise.resolve(null),
        candidateIds.length > 0
          ? this.locationRepository.findDistrictsByIds(candidateIds)
          : Promise.resolve([]),
      ]);

      return {
        pincode: row.pincode.trim(),
        stateCode: row.state_code ?? null,
        districtId: row.ambiguous ? null : row.district_id ?? null,
        ambiguous: row.ambiguous,
        candidateDistrictIds: candidateIds,
        state: stateRow ? mapState(stateRow) : null,
        district: !row.ambiguous && primaryDistrictRow ? mapDistrict(primaryDistrictRow) : null,
        candidates: candidateRows.map(mapDistrict),
      };
    });
  }

  /**
   * CACHE-04: Post-commit invalidation hook for admin location writes.
   * Clears in-process L1 and either deletes targeted keys or bumps the `loc` namespace version.
   */
  async invalidateReferenceCache(target?: {
    readonly states?: boolean;
    readonly stateCode?: number;
    readonly pincode?: string;
    readonly bumpNamespace?: boolean;
  }): Promise<void> {
    this.l1.clear();
    if (!this.cacheService?.isEnabled()) return;

    if (!target || target.bumpNamespace) {
      await this.invalidation?.bumpNamespaceVersion('loc');
      return;
    }

    const ns = this.invalidation ? await this.invalidation.getNamespaceVersion('loc') : 1;
    const keys: string[] = [];
    if (target.states) keys.push(buildCacheKey({ domain: 'loc', version: ns, id: 'states' }));
    if (target.stateCode !== undefined) {
      keys.push(buildCacheKey({ domain: 'loc', version: ns, id: `dist:${target.stateCode}` }));
    }
    if (target.pincode) {
      keys.push(buildCacheKey({ domain: 'loc', version: ns, id: `pin:${target.pincode}` }));
    }
    await (this.invalidation ? this.invalidation.invalidateKeys(keys) : this.cacheService.del(...keys));
  }

  async submitCustomLocation(
    input: SubmitCustomLocationInput,
    actorId: string,
  ): Promise<
    | { status: 'matched_canonical'; stateCode: number | null; districtId: string | null }
    | { status: 'submitted'; submissionId: string; deduplicated: boolean }
  > {
    if (input.stateCode != null) {
      const state = await this.locationRepository.findStateByCode(input.stateCode);
      if (!state) {
        throw new BadRequestException('INVALID_STATE_CODE');
      }
    }

    // Intercept exact matches against canonical states/districts (no duplicate pending rows)
    const canonicalMatch = await this.locationRepository.findCanonicalMatch(
      input.stateCode,
      input.customStateName,
      input.customDistrictName,
    );
    if (canonicalMatch) {
      return {
        status: 'matched_canonical',
        stateCode: canonicalMatch.stateCode,
        districtId: canonicalMatch.districtId,
      };
    }

    // Per-user daily cap to prevent table-bloat flooding (Hard Invariant / S4)
    const oneDayAgoIso = new Date(Date.now() - 86_400_000).toISOString();
    const recentCount = await this.locationRepository.countRecentSubmissionsByUser(actorId, oneDayAgoIso);
    if (recentCount >= 10) {
      throw new HttpException('LOCATION_SUBMISSION_DAILY_LIMIT', HttpStatus.TOO_MANY_REQUESTS);
    }

    const { row, deduplicated } = await this.locationRepository.recordCustomSubmission(input, actorId);
    return {
      status: 'submitted',
      submissionId: row.id,
      deduplicated,
    };
  }

  async listSubmissions(
    status: LocationSubmissionStatus,
    limit: number,
    offset: number,
  ): Promise<{ submissions: LocationSubmissionRow[] }> {
    const submissions = await this.locationRepository.listSubmissions(status, limit, offset);
    return { submissions };
  }

  async reviewSubmission(
    id: string,
    input: ReviewLocationSubmissionInput,
    adminUserId: string,
  ): Promise<{ submission: LocationSubmissionRow }> {
    const existing = await this.locationRepository.findSubmissionById(id);
    if (!existing) {
      throw new NotFoundException('LOCATION_SUBMISSION_NOT_FOUND');
    }

    let resolvedDistrictId: string | null = null;
    let nextStatus: LocationSubmissionStatus = 'rejected';

    if (input.action === 'approve') {
      if (existing.state_code == null || !existing.custom_district_name) {
        throw new BadRequestException('LOCATION_APPROVAL_REQUIRES_CANONICAL_STATE');
      }
      const createdDistrict = await this.locationRepository.createManualDistrict({
        stateCode: existing.state_code,
        nameEn: existing.custom_district_name,
        notes: input.reviewNote ?? `Promoted from location submission ${existing.id}`,
      });
      resolvedDistrictId = createdDistrict.id;
      nextStatus = 'approved';
      await this.invalidateReferenceCache({ stateCode: existing.state_code });
    } else if (input.action === 'merge') {
      if (!input.resolvedDistrictId) {
        throw new BadRequestException('RESOLVED_DISTRICT_ID_REQUIRED');
      }
      const targetDistrict = await this.locationRepository.findDistrictById(input.resolvedDistrictId);
      if (!targetDistrict || !targetDistrict.is_active) {
        throw new BadRequestException('INVALID_DISTRICT_ID');
      }
      resolvedDistrictId = targetDistrict.id;
      nextStatus = 'merged';
    }

    const updated = await this.locationRepository.updateSubmissionReview(id, {
      status: nextStatus,
      resolvedDistrictId,
      reviewedBy: adminUserId,
      reviewNote: input.reviewNote ?? null,
    });

    await this.auditLogRepo?.append({
      id: crypto.randomUUID(),
      actor_id: adminUserId,
      action: `location_submission_${nextStatus}`,
      meta: {
        submissionId: existing.id,
        normalizedKey: existing.normalized_key,
        resolvedDistrictId,
        reviewNote: input.reviewNote ?? null,
      },
      created_at: new Date().toISOString(),
    });

    return { submission: updated };
  }

  async getHealth(): Promise<{
    statesCount: number;
    activeDistrictsCount: number;
    pincodesCount: number;
    ambiguousPincodesCount: number;
    latestImportRun: GeoImportRunRow | null;
    healthy: boolean;
  }> {
    const [counts, latestImportRun] = await Promise.all([
      this.locationRepository.getReferenceCounts(),
      this.locationRepository.getLatestImportRun(),
    ]);
    const healthy =
      counts.statesCount >= 36 &&
      counts.activeDistrictsCount >= 785 &&
      counts.pincodesCount >= 19000;
    return {
      ...counts,
      latestImportRun,
      healthy,
    };
  }
}
