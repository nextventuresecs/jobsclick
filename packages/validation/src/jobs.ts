import { z } from 'zod';

export const industryCategoryValues = [
  'technology',
  'manufacturing',
  'sales_operations',
  'logistics_supply',
  'creative_services',
  'healthcare_services',
] as const;

export const legacyCategoryValues = ['blue', 'white', 'grey', 'open'] as const;

export const allJobCategoryValues = [
  ...industryCategoryValues,
  ...legacyCategoryValues,
] as const;

export const industryCategorySchema = z.enum(industryCategoryValues);
export type IndustryCategory = z.infer<typeof industryCategorySchema>;

export const legacyCategorySchema = z.enum(legacyCategoryValues);
export type LegacyCategory = z.infer<typeof legacyCategorySchema>;

export const jobCategorySchema = z.enum(allJobCategoryValues);
export type JobCategory = z.infer<typeof jobCategorySchema>;

export const isIndustryCategory = (category: string): category is IndustryCategory => {
  return (industryCategoryValues as readonly string[]).includes(category);
};

export const applicationStatusValues = [
  'applied',
  'under_review',
  'shortlisted',
  'interview_scheduled',
  'selected',
  'rejected',
  'hired',
] as const;

export const applicationStatusSchema = z.enum(applicationStatusValues);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

export const employmentTypeValues = [
  'Full-time',
  'Part-time',
  'Contract',
  'Apprenticeship',
  'Shift-based',
] as const;

export const employmentTypeSchema = z.enum(employmentTypeValues);
export type EmploymentType = z.infer<typeof employmentTypeSchema>;

export const experienceLevelValues = [
  'Fresher',
  '1-2 Years',
  '3-5 Years',
  '5+ Years',
] as const;

export const experienceLevelSchema = z.enum(experienceLevelValues);
export type ExperienceLevel = z.infer<typeof experienceLevelSchema>;

const jobSchema = z.object({
  title: z.string().min(3, 'Job title must be at least 3 characters'),
  description: z.string().min(10, 'Job description must be at least 10 characters'),
  category: jobCategorySchema,
  employmentType: employmentTypeSchema,
  experienceLevel: experienceLevelSchema,
  minPay: z.number().min(0, 'Minimum pay must be positive'),
  maxPay: z.number().min(0, 'Maximum pay must be positive'),
  city: z.string().min(2, 'City is required'),
  district: z.string().min(2, 'District is required'),
  state: z.string(),
  stateCode: z.number().int().positive().nullable().optional(),
  districtId: z.guid().nullable().optional(),
  openings: z.number().int().min(1),
  skills: z.array(z.string()),
  expiryDate: z.string().optional(),
});

export const createJobSchema = jobSchema.extend({
  category: jobSchema.shape.category.default('white'),
  employmentType: jobSchema.shape.employmentType.default('Full-time'),
  experienceLevel: jobSchema.shape.experienceLevel.default('Fresher'),
  state: jobSchema.shape.state.default('India'),
  openings: jobSchema.shape.openings.default(1),
  skills: jobSchema.shape.skills.default([]),
});

export const updateJobSchema = jobSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const postedDaysSchema = z.enum(['1', '7', '30']);

export const jobFilterSchema = z.object({
  keyword: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  category: jobCategorySchema.optional(),
  employmentType: employmentTypeSchema.optional(),
  experienceLevel: experienceLevelSchema.optional(),
  postedDays: postedDaysSchema.optional(),
  minPay: z.coerce.number().optional(),
  companyId: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const updateApplicationStatusSchema = z.object({
  status: applicationStatusSchema,
});

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type UpdateJobInput = z.infer<typeof updateJobSchema>;
export type JobFilterInput = z.infer<typeof jobFilterSchema>;
export type UpdateApplicationStatusInput = z.infer<typeof updateApplicationStatusSchema>;

export const FEATURED_PROMOTION_PRICING: Record<7 | 14 | 30, number> = {
  7: 50,
  14: 90,
  30: 160,
};

export const promoteJobSchema = z.object({
  durationDays: z.union([z.literal(7), z.literal(14), z.literal(30)]),
});
export type PromoteJobInput = z.infer<typeof promoteJobSchema>;

export const createJobAlertSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(100),
  filters: z.record(z.string(), z.unknown()).default({}),
  frequency: z.enum(['daily', 'weekly']).default('daily'),
});
export type CreateJobAlertInput = z.infer<typeof createJobAlertSchema>;

export const jobAlertResponseSchema = z.object({
  id: z.guid(),
  userId: z.guid(),
  title: z.string(),
  filters: z.record(z.string(), z.unknown()),
  frequency: z.enum(['daily', 'weekly']),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type JobAlertResponse = z.infer<typeof jobAlertResponseSchema>;

