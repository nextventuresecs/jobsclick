import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
} from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Database,
  DistrictRow,
  GeoImportRunRow,
  LocationSubmissionRow,
  PincodeRow,
  StateRow,
} from '@indian-job-portal/database';
import {
  buildLocationSubmissionKey,
  isTestEnv,
  normalizeLocationLabel,
  type LocationSubmissionEntityType,
  type LocationSubmissionStatus,
} from '@indian-job-portal/validation';
import { PersistentDatabaseStore, SUPABASE_CLIENT } from '../supabase.provider.js';

@Injectable()
export class LocationRepository {
  private readonly logger = new Logger(LocationRepository.name);
  private readonly store = PersistentDatabaseStore.getInstance();
  private readonly testMode: boolean;

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient<Database>,
    @Optional() isTestMode?: boolean,
  ) {
    this.testMode = isTestEnv() && typeof isTestMode === 'boolean' ? isTestMode : isTestEnv();
  }

  async findAllStates(): Promise<StateRow[]> {
    if (this.testMode) {
      return Object.values(this.store.getTable<StateRow>('states')).sort((a, b) =>
        a.name_en.localeCompare(b.name_en),
      );
    }

    const { data, error } = await this.supabase
      .from('states')
      .select('lgd_code, name_en, name_hi, is_ut')
      .order('name_en', { ascending: true });

    if (error) {
      this.logger.error(`Failed fetching states: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as StateRow[]) ?? [];
  }

  async findStateByCode(lgdCode: number): Promise<StateRow | null> {
    if (this.testMode) {
      return Object.values(this.store.getTable<StateRow>('states')).find(
        (s) => s.lgd_code === lgdCode,
      ) ?? null;
    }

    const { data, error } = await this.supabase
      .from('states')
      .select('lgd_code, name_en, name_hi, is_ut')
      .eq('lgd_code', lgdCode)
      .maybeSingle();

    if (error) {
      this.logger.error(`Failed fetching state ${lgdCode}: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as StateRow) ?? null;
  }

  async findDistrictsByState(stateCode: number): Promise<DistrictRow[]> {
    if (this.testMode) {
      return Object.values(this.store.getTable<DistrictRow>('districts'))
        .filter((d) => d.state_code === stateCode && d.is_active)
        .sort((a, b) => a.name_en.localeCompare(b.name_en));
    }

    const { data, error } = await this.supabase
      .from('districts')
      .select('id, lgd_code, state_code, name_en, name_hi, is_active, source, effective_from, notes')
      .eq('state_code', stateCode)
      .eq('is_active', true)
      .order('name_en', { ascending: true });

    if (error) {
      this.logger.error(`Failed fetching districts for state ${stateCode}: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as DistrictRow[]) ?? [];
  }

  async findDistrictById(id: string): Promise<DistrictRow | null> {
    if (this.testMode) {
      const table = this.store.getTable<DistrictRow>('districts');
      return table[id] ?? Object.values(table).find((d) => d.id === id) ?? null;
    }

    const { data, error } = await this.supabase
      .from('districts')
      .select('id, lgd_code, state_code, name_en, name_hi, is_active, source, effective_from, notes')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      this.logger.error(`Failed fetching district ${id}: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as DistrictRow) ?? null;
  }

  async findDistrictsByIds(ids: readonly string[]): Promise<DistrictRow[]> {
    if (ids.length === 0) return [];
    if (this.testMode) {
      const wanted = new Set(ids);
      return Object.values(this.store.getTable<DistrictRow>('districts'))
        .filter((d) => wanted.has(d.id) && d.is_active)
        .sort((a, b) => a.name_en.localeCompare(b.name_en));
    }

    const { data, error } = await this.supabase
      .from('districts')
      .select('id, lgd_code, state_code, name_en, name_hi, is_active, source, effective_from, notes')
      .in('id', [...ids])
      .eq('is_active', true)
      .order('name_en', { ascending: true });

    if (error) {
      this.logger.error(`Failed fetching candidate districts: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as DistrictRow[]) ?? [];
  }

  async findPincode(pincode: string): Promise<PincodeRow | null> {
    if (this.testMode) {
      const table = this.store.getTable<PincodeRow>('pincodes');
      return table[pincode] ?? Object.values(table).find((p) => p.pincode === pincode) ?? null;
    }

    const { data, error } = await this.supabase
      .from('pincodes')
      .select('pincode, state_code, district_id, ambiguous, candidate_district_ids')
      .eq('pincode', pincode)
      .maybeSingle();

    if (error) {
      this.logger.error(`Failed fetching pincode ${pincode}: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as PincodeRow) ?? null;
  }

  async validateDistrictForState(
    stateCode?: number | null,
    districtId?: string | null,
    options?: { readonly requireActiveDistrict?: boolean },
  ): Promise<{
    stateCode: number | null;
    districtId: string | null;
    stateNameEn: string | null;
    districtNameEn: string | null;
  }> {
    if (stateCode == null && districtId == null) {
      return { stateCode: null, districtId: null, stateNameEn: null, districtNameEn: null };
    }

    const requireActive = options?.requireActiveDistrict ?? true;

    if (districtId != null) {
      const district = await this.findDistrictById(districtId);
      if (!district || (requireActive && !district.is_active)) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'INVALID_DISTRICT_ID',
          message: 'Selected district does not exist or is inactive.',
        });
      }
      if (stateCode != null && district.state_code !== stateCode) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'DISTRICT_STATE_MISMATCH',
          message: 'Selected district does not belong to the selected state.',
        });
      }
      const state = await this.findStateByCode(district.state_code);
      return {
        stateCode: district.state_code,
        districtId: district.id,
        stateNameEn: state?.name_en ?? null,
        districtNameEn: district.name_en,
      };
    }

    const state = await this.findStateByCode(stateCode!);
    if (!state) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'INVALID_STATE_CODE',
        message: 'Selected state does not exist.',
      });
    }
    return {
      stateCode: state.lgd_code,
      districtId: null,
      stateNameEn: state.name_en,
      districtNameEn: null,
    };
  }

  async findCanonicalMatch(
    stateCode: number | null | undefined,
    customStateName: string | null | undefined,
    customDistrictName: string | null | undefined,
  ): Promise<{ stateCode: number | null; districtId: string | null } | null> {
    let resolvedStateCode: number | null = stateCode ?? null;
    if (resolvedStateCode == null && customStateName) {
      const targetState = normalizeLocationLabel(customStateName).toLowerCase();
      const states = await this.findAllStates();
      const matchedState = states.find(
        (s) =>
          normalizeLocationLabel(s.name_en).toLowerCase() === targetState ||
          (s.name_hi != null && normalizeLocationLabel(s.name_hi).toLowerCase() === targetState),
      );
      if (matchedState) {
        resolvedStateCode = matchedState.lgd_code;
      }
    }

    if (resolvedStateCode != null && customDistrictName) {
      const targetDistrict = normalizeLocationLabel(customDistrictName).toLowerCase();
      const districts = await this.findDistrictsByState(resolvedStateCode);
      const matchedDistrict = districts.find(
        (d) =>
          normalizeLocationLabel(d.name_en).toLowerCase() === targetDistrict ||
          (d.name_hi != null && normalizeLocationLabel(d.name_hi).toLowerCase() === targetDistrict),
      );
      if (matchedDistrict) {
        return { stateCode: resolvedStateCode, districtId: matchedDistrict.id };
      }
    }

    // State-only custom entry matched an existing canonical state
    if (resolvedStateCode != null && !customDistrictName && customStateName) {
      return { stateCode: resolvedStateCode, districtId: null };
    }

    return null;
  }

  async countRecentSubmissionsByUser(userId: string, sinceIso: string): Promise<number> {
    if (this.testMode) {
      const sinceMs = new Date(sinceIso).getTime();
      return Object.values(this.store.getTable<LocationSubmissionRow>('location_submissions')).filter(
        (row) => row.submitted_by === userId && new Date(row.created_at).getTime() >= sinceMs,
      ).length;
    }

    const { count, error } = await this.supabase
      .from('location_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('submitted_by', userId)
      .gte('created_at', sinceIso);

    if (error) {
      this.logger.error(`Failed counting recent location submissions: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return count ?? 0;
  }

  async recordCustomSubmission(
    input: {
      stateCode?: number | null;
      customStateName?: string | null;
      customDistrictName?: string | null;
      pincode?: string | null;
      entityType: LocationSubmissionEntityType;
    },
    actorId: string,
  ): Promise<{ row: LocationSubmissionRow; deduplicated: boolean }> {
    const normalizedKey = buildLocationSubmissionKey(
      input.stateCode,
      input.customStateName,
      input.customDistrictName,
    );
    const nowIso = new Date().toISOString();

    if (this.testMode) {
      const table = this.store.getTable<LocationSubmissionRow>('location_submissions');
      const existing = Object.values(table).find((r) => r.normalized_key === normalizedKey);
      if (existing) {
        const updated: LocationSubmissionRow = {
          ...existing,
          occurrence_count: existing.occurrence_count + 1,
          updated_at: nowIso,
        };
        this.store.setRow('location_submissions', existing.id, updated);
        return { row: updated, deduplicated: true };
      }
      const created: LocationSubmissionRow = {
        id: crypto.randomUUID(),
        normalized_key: normalizedKey,
        state_code: input.stateCode ?? null,
        custom_state_name: input.customStateName ?? null,
        custom_district_name: input.customDistrictName ?? null,
        pincode: input.pincode ?? null,
        entity_type: input.entityType,
        occurrence_count: 1,
        status: 'pending',
        resolved_district_id: null,
        submitted_by: actorId,
        reviewed_by: null,
        review_note: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.store.setRow('location_submissions', created.id, created);
      return { row: created, deduplicated: false };
    }

    const { data: inserted, error: insertError } = await this.supabase
      .from('location_submissions')
      .insert({
        normalized_key: normalizedKey,
        state_code: input.stateCode ?? null,
        custom_state_name: input.customStateName ?? null,
        custom_district_name: input.customDistrictName ?? null,
        pincode: input.pincode ?? null,
        entity_type: input.entityType,
        occurrence_count: 1,
        status: 'pending',
        submitted_by: actorId,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();

    if (!insertError && inserted) {
      return { row: inserted as LocationSubmissionRow, deduplicated: false };
    }

    if (insertError?.code !== '23505') {
      this.logger.error(`Failed inserting location submission: ${insertError?.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    // Deduplicated collision on normalized_key: increment occurrence_count
    const { data: existing, error: fetchError } = await this.supabase
      .from('location_submissions')
      .select('*')
      .eq('normalized_key', normalizedKey)
      .single();

    if (fetchError || !existing) {
      this.logger.error(`Failed reading existing location submission: ${fetchError?.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    const current = existing as LocationSubmissionRow;
    const { data: updated, error: updateError } = await this.supabase
      .from('location_submissions')
      .update({
        occurrence_count: current.occurrence_count + 1,
        updated_at: nowIso,
      })
      .eq('id', current.id)
      .select('*')
      .single();

    if (updateError || !updated) {
      this.logger.error(`Failed incrementing location submission: ${updateError?.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return { row: updated as LocationSubmissionRow, deduplicated: true };
  }

  async findSubmissionById(id: string): Promise<LocationSubmissionRow | null> {
    if (this.testMode) {
      const table = this.store.getTable<LocationSubmissionRow>('location_submissions');
      return table[id] ?? Object.values(table).find((r) => r.id === id) ?? null;
    }

    const { data, error } = await this.supabase
      .from('location_submissions')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      this.logger.error(`Failed fetching location submission ${id}: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as LocationSubmissionRow) ?? null;
  }

  async listSubmissions(
    status: LocationSubmissionStatus,
    limit: number,
    offset: number,
  ): Promise<LocationSubmissionRow[]> {
    if (this.testMode) {
      return Object.values(this.store.getTable<LocationSubmissionRow>('location_submissions'))
        .filter((r) => r.status === status)
        .sort(
          (a, b) =>
            b.occurrence_count - a.occurrence_count ||
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
        )
        .slice(offset, offset + limit);
    }

    const { data, error } = await this.supabase
      .from('location_submissions')
      .select('*')
      .eq('status', status)
      .order('occurrence_count', { ascending: false })
      .order('updated_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      this.logger.error(`Failed listing location submissions: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as LocationSubmissionRow[]) ?? [];
  }

  async createManualDistrict(input: {
    stateCode: number;
    nameEn: string;
    notes: string;
  }): Promise<DistrictRow> {
    const newRow: DistrictRow = {
      id: crypto.randomUUID(),
      lgd_code: null,
      state_code: input.stateCode,
      name_en: input.nameEn,
      name_hi: null,
      is_active: true,
      source: 'manual-gazette',
      effective_from: null,
      notes: input.notes,
    };

    if (this.testMode) {
      this.store.setRow('districts', newRow.id, newRow);
      return newRow;
    }

    const { data, error } = await this.supabase
      .from('districts')
      .insert({
        state_code: newRow.state_code,
        name_en: newRow.name_en,
        name_hi: null,
        is_active: true,
        source: 'manual-gazette',
        notes: newRow.notes,
      })
      .select('*')
      .single();

    if (error || !data) {
      this.logger.error(`Failed creating manual district: ${error?.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return data as DistrictRow;
  }

  async updateSubmissionReview(
    id: string,
    updates: {
      status: LocationSubmissionStatus;
      resolvedDistrictId: string | null;
      reviewedBy: string;
      reviewNote: string | null;
    },
  ): Promise<LocationSubmissionRow> {
    const nowIso = new Date().toISOString();
    if (this.testMode) {
      const existing = await this.findSubmissionById(id);
      if (!existing) {
        throw new InternalServerErrorException('LOCATION_SUBMISSION_NOT_FOUND');
      }
      const updated: LocationSubmissionRow = {
        ...existing,
        status: updates.status,
        resolved_district_id: updates.resolvedDistrictId,
        reviewed_by: updates.reviewedBy,
        review_note: updates.reviewNote,
        updated_at: nowIso,
      };
      this.store.setRow('location_submissions', id, updated);
      return updated;
    }

    const { data, error } = await this.supabase
      .from('location_submissions')
      .update({
        status: updates.status,
        resolved_district_id: updates.resolvedDistrictId,
        reviewed_by: updates.reviewedBy,
        review_note: updates.reviewNote,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      this.logger.error(`Failed updating location submission ${id}: ${error?.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return data as LocationSubmissionRow;
  }

  async getLatestImportRun(): Promise<GeoImportRunRow | null> {
    if (this.testMode) {
      const runs = Object.values(this.store.getTable<GeoImportRunRow>('geo_import_runs')).sort(
        (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime(),
      );
      return runs[0] ?? null;
    }

    const { data, error } = await this.supabase
      .from('geo_import_runs')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      this.logger.error(`Failed fetching latest geo import run: ${error.message}`);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return (data as GeoImportRunRow) ?? null;
  }

  async getReferenceCounts(): Promise<{
    statesCount: number;
    activeDistrictsCount: number;
    pincodesCount: number;
    ambiguousPincodesCount: number;
  }> {
    if (this.testMode) {
      const states = Object.values(this.store.getTable<StateRow>('states'));
      const districts = Object.values(this.store.getTable<DistrictRow>('districts')).filter(
        (d) => d.is_active,
      );
      const pincodes = Object.values(this.store.getTable<PincodeRow>('pincodes'));
      return {
        statesCount: states.length,
        activeDistrictsCount: districts.length,
        pincodesCount: pincodes.length,
        ambiguousPincodesCount: pincodes.filter((p) => p.ambiguous).length,
      };
    }

    const [statesRes, districtsRes, pincodesRes, ambigRes] = await Promise.all([
      this.supabase.from('states').select('lgd_code', { count: 'exact', head: true }),
      this.supabase.from('districts').select('id', { count: 'exact', head: true }).eq('is_active', true),
      this.supabase.from('pincodes').select('pincode', { count: 'exact', head: true }),
      this.supabase.from('pincodes').select('pincode', { count: 'exact', head: true }).eq('ambiguous', true),
    ]);

    if (statesRes.error || districtsRes.error || pincodesRes.error || ambigRes.error) {
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return {
      statesCount: statesRes.count ?? 0,
      activeDistrictsCount: districtsRes.count ?? 0,
      pincodesCount: pincodesRes.count ?? 0,
      ambiguousPincodesCount: ambigRes.count ?? 0,
    };
  }
}
