import { z } from 'zod';

export const stateCodeSchema = z.coerce.number().int().positive();
export const districtIdSchema = z.guid();
export const indianPincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Must be a valid 6-digit Indian PIN code');

export const locationDistrictsQuerySchema = z.object({
  state: stateCodeSchema,
});

export const locationPincodeParamSchema = z.object({
  pin: indianPincodeSchema,
});

export const locationStateSchema = z.object({
  lgdCode: z.number().int().positive(),
  nameEn: z.string(),
  nameHi: z.string().nullable(),
  isUt: z.boolean(),
});

export const locationDistrictSchema = z.object({
  id: z.guid(),
  lgdCode: z.number().int().positive().nullable(),
  stateCode: z.number().int().positive(),
  nameEn: z.string(),
  nameHi: z.string().nullable(),
  isActive: z.boolean(),
  source: z.enum(['lgd', 'manual-gazette']),
});

export const locationPincodeResponseSchema = z.object({
  pincode: indianPincodeSchema,
  stateCode: z.number().int().positive().nullable(),
  districtId: z.guid().nullable(),
  ambiguous: z.boolean(),
  candidateDistrictIds: z.array(z.guid()),
  state: locationStateSchema.nullable(),
  district: locationDistrictSchema.nullable(),
  candidates: z.array(locationDistrictSchema),
});

export type LocationState = z.infer<typeof locationStateSchema>;
export type LocationDistrict = z.infer<typeof locationDistrictSchema>;
export type LocationPincodeResponse = z.infer<typeof locationPincodeResponseSchema>;

export const LOCATION_SUBMISSION_ENTITY_TYPES = [
  'job_seeker_profile',
  'business_profile',
  'institution_profile',
  'job',
] as const;

export const LOCATION_SUBMISSION_STATUSES = ['pending', 'approved', 'merged', 'rejected'] as const;

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const BIDI_OVERRIDE_REGEX = /[\u202A-\u202E\u2066-\u2069]/;
const URL_LIKE_REGEX = /(?:https?:\/\/|www\.)/i;
const CSV_FORMULA_PREFIX_REGEX = /^[=+\-@]/;
const ALLOWED_LOCATION_CHARS_REGEX = /^[\p{L}\p{M}\p{N}\s.'\-/()]+$/u;

export function normalizeLocationLabel(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ');
}

export function buildLocationSubmissionKey(
  stateCode: number | null | undefined,
  customStateName: string | null | undefined,
  customDistrictName: string | null | undefined,
): string {
  const statePart =
    stateCode != null
      ? `state:${stateCode}`
      : `state_name:${normalizeLocationLabel(customStateName ?? '').toLowerCase()}`;
  const districtPart = `dist:${normalizeLocationLabel(customDistrictName ?? '').toLowerCase()}`;
  return `${statePart}|${districtPart}`;
}

export const customLocationNameSchema = z
  .string()
  .transform(normalizeLocationLabel)
  .refine((v) => v.length >= 2 && v.length <= 80, {
    message: 'Location name must be between 2 and 80 characters',
  })
  .refine((v) => !CONTROL_CHAR_REGEX.test(v), {
    message: 'Location name must not contain control characters',
  })
  .refine((v) => !BIDI_OVERRIDE_REGEX.test(v), {
    message: 'Location name must not contain bidirectional override characters',
  })
  .refine((v) => !v.includes('<') && !v.includes('>'), {
    message: 'Location name must not contain angle brackets',
  })
  .refine((v) => !URL_LIKE_REGEX.test(v), {
    message: 'Location name must not contain URLs',
  })
  .refine((v) => !CSV_FORMULA_PREFIX_REGEX.test(v), {
    message: 'Location name must not start with formula characters',
  })
  .refine((v) => ALLOWED_LOCATION_CHARS_REGEX.test(v), {
    message: 'Location name contains unsupported characters',
  });

export const submitCustomLocationSchema = z
  .object({
    stateCode: stateCodeSchema.nullable().optional(),
    customStateName: customLocationNameSchema.nullable().optional(),
    customDistrictName: customLocationNameSchema.nullable().optional(),
    pincode: indianPincodeSchema.nullable().optional(),
    entityType: z.enum(LOCATION_SUBMISSION_ENTITY_TYPES),
  })
  .strict()
  .refine(
    (data) => Boolean(data.customStateName || data.customDistrictName),
    {
      message: 'Either customStateName or customDistrictName is required',
      path: ['customDistrictName'],
    },
  )
  .refine(
    (data) => !(data.stateCode != null && data.customStateName),
    {
      message: 'Provide either stateCode or customStateName, not both',
      path: ['customStateName'],
    },
  );

export const locationSubmissionsQuerySchema = z
  .object({
    status: z.enum(LOCATION_SUBMISSION_STATUSES).default('pending'),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export const reviewLocationSubmissionSchema = z
  .object({
    action: z.enum(['approve', 'merge', 'reject']),
    resolvedDistrictId: districtIdSchema.optional(),
    reviewNote: z
      .string()
      .transform(normalizeLocationLabel)
      .refine((v) => v.length <= 500, { message: 'Review note must be at most 500 characters' })
      .refine((v) => !CONTROL_CHAR_REGEX.test(v) && !BIDI_OVERRIDE_REGEX.test(v), {
        message: 'Review note contains disallowed control characters',
      })
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.action !== 'merge' || Boolean(data.resolvedDistrictId),
    {
      message: 'resolvedDistrictId is required when merging a submission',
      path: ['resolvedDistrictId'],
    },
  );

export type LocationSubmissionEntityType = (typeof LOCATION_SUBMISSION_ENTITY_TYPES)[number];
export type LocationSubmissionStatus = (typeof LOCATION_SUBMISSION_STATUSES)[number];
export type SubmitCustomLocationInput = z.infer<typeof submitCustomLocationSchema>;
export type LocationSubmissionsQuery = z.infer<typeof locationSubmissionsQuerySchema>;
export type ReviewLocationSubmissionInput = z.infer<typeof reviewLocationSubmissionSchema>;
