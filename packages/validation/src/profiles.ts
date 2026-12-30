import { z } from 'zod';
import { jobCategorySchema } from './jobs';
import { optionalHttpUrlSchema } from './safe-url';
import { socialLinksSchema } from './social-posts';

export const seekerTypeSchema = z.enum(['student', 'individual']);

export const institutionStudentMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(1000),
  })
  .strict();

export type InstitutionStudentMessageInput = z.infer<typeof institutionStudentMessageSchema>;

export interface InstitutionStudentApplication {
  id: string;
  jobTitle: string | null;
  status: string;
}

export interface InstitutionStudentResume {
  name: string | null;
  qualification: string | null;
  city: string | null;
  skills: string[];
  experienceYears: number | null;
}

export interface InstitutionStudentMessage {
  id: string;
  body: string;
  createdAt: string;
}

/**
 * Blocks direct contact details (email, URLs, domains, 7+ digits even separated by punctuation)
 * after Unicode NFKC normalization and stripping invisible format characters (\p{Cf}).
 */
export function containsDirectContact(value: string): boolean {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '');
  return /@|https?:|\bwww\.|[\p{L}\p{N}-]+\.[\p{L}]{2,}(?:\b|$)|(?:\p{Nd}[\s.()+/-]*){7}/iu.test(text);
}

export const seekerEmploymentTypeSchema = z.enum([
  'full_time',
  'part_time',
  'contract',
  'internship',
  'apprenticeship',
  'freelance',
]);
export type SeekerEmploymentType = z.infer<typeof seekerEmploymentTypeSchema>;

export const workModeSchema = z.enum(['onsite', 'hybrid', 'remote']);
export type WorkMode = z.infer<typeof workModeSchema>;

export const noticePeriodSchema = z.enum([
  'immediate',
  '15_days',
  '30_days',
  '60_days',
  'serving',
]);
export type NoticePeriod = z.infer<typeof noticePeriodSchema>;

export const seekerMediaKindSchema = z.enum(['photo', 'cover', 'logo']);
export type SeekerMediaKind = z.infer<typeof seekerMediaKindSchema>;

export const seekerExperienceSchema = z.object({
  id: z.string().min(1).max(64),
  role: z.string().min(1).max(120),
  company: z.string().min(1).max(160),
  logoUrl: optionalHttpUrlSchema,
  location: z.string().max(120).optional(),
  startDate: z.string().max(32).optional(),
  endDate: z.string().max(32).optional(),
  isCurrent: z.boolean().default(false),
  description: z.string().max(1000).optional(),
});
export type SeekerExperience = z.infer<typeof seekerExperienceSchema>;

export const seekerEducationSchema = z.object({
  id: z.string().min(1).max(64),
  qualification: z.string().min(1).max(160),
  institution: z.string().min(1).max(160),
  logoUrl: optionalHttpUrlSchema,
  passingYear: z.string().max(16).optional(),
  description: z.string().max(1000).optional(),
});
export type SeekerEducation = z.infer<typeof seekerEducationSchema>;

export const seekerCertificationSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(160),
  issuer: z.string().min(1).max(160),
  logoUrl: optionalHttpUrlSchema,
  issueYear: z.string().max(16).optional(),
  description: z.string().max(1000).optional(),
});
export type SeekerCertification = z.infer<typeof seekerCertificationSchema>;

export const jobSeekerProfileSchema = z
  .object({
    fullName: z.string().min(2, 'Full name is required'),
    photoUrl: optionalHttpUrlSchema,
    coverUrl: optionalHttpUrlSchema,
    seekerType: seekerTypeSchema.default('individual'),
    gender: z.enum(['Male', 'Female', 'Other']).optional(),
    dob: z.string().optional(),
    apaarId: z.string().optional(),
    aadhaarLastFour: z
      .string()
      .regex(/^\d{4}$/, 'Must be exactly the last 4 digits of Aadhaar')
      .optional(),
    dpdpConsentGiven: z.boolean().default(false),
    skills: z.array(z.string()).default([]),
    preferredCategories: z.array(jobCategorySchema).default(['manufacturing']),
    city: z.string().min(2, 'City is required'),
    district: z.string().optional(),
    state: z.string().optional(),
    stateCode: z.number().int().positive().nullable().optional(),
    districtId: z.guid().nullable().optional(),
    pincode: z.string().regex(/^\d{6}$/, 'Must be a 6-digit Indian PIN code').optional().or(z.literal('')),
    qualification: z.string().optional(),
    institution: z.string().optional(),
    graduationYear: z.string().optional(),
    experienceYears: z.coerce.number().min(0).optional(),
    currentRole: z.string().optional(),
    languages: z.array(z.string()).optional(),
    preferredLocations: z.array(z.string()).optional(),
    willingToRelocate: z.boolean().optional(),
    bio: z.string().max(2000).optional(),
    headline: z.string().trim().max(140).optional(),
    employmentType: seekerEmploymentTypeSchema.optional(),
    workMode: workModeSchema.optional(),
    noticePeriod: noticePeriodSchema.optional(),
    openToWork: z.boolean().optional(),
    socialLinks: socialLinksSchema.optional(),
    experiences: z.array(seekerExperienceSchema).max(20).optional(),
    educations: z.array(seekerEducationSchema).max(20).optional(),
    certifications: z.array(seekerCertificationSchema).max(20).optional(),
  })
  .refine(
    (data) => {
      if ((data.aadhaarLastFour || data.apaarId) && !data.dpdpConsentGiven) {
        return false;
      }
      return true;
    },
    {
      message: 'DPDP consent must be accepted before submitting Aadhaar or APAAR ID',
      path: ['dpdpConsentGiven'],
    },
  );

export const businessProfileSchema = z.object({
  companyName: z.string().min(2, 'Company name is required'),
  ownershipType: z.enum([
    'Proprietorship',
    'Private Limited',
    'LLP',
    'Public Limited',
    'Registered',
    'Unregistered',
  ]),
  companySize: z.enum(['Micro', 'Small', 'Medium']).default('Small'),
  sector: z.string().min(2, 'Sector is required'),
  address: z.string().min(5, 'Address is required'),
  city: z.string().min(2, 'City is required'),
  district: z.string().min(2, 'District is required'),
  state: z.string().optional(),
  stateCode: z.number().int().positive().nullable().optional(),
  districtId: z.guid().nullable().optional(),
  pincode: z.string().regex(/^\d{6}$/, 'Must be a 6-digit Indian PIN code').optional().or(z.literal('')),
  logoUrl: optionalHttpUrlSchema,
  // Fields from Check sheet of msme_business_onboarding_template.xlsx
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  website: optionalHttpUrlSchema,
  yearOfRegistration: z.string().optional(),
  commencementYear: z.string().optional(),
  founderOrDirector: z.string().optional(),
  directorPhotoUrl: optionalHttpUrlSchema,
  designation: z.string().optional(),
  knowMyBusiness: z.string().optional(),
  productsBrief: z.string().optional(),
  servicesBrief: z.string().optional(),
  socialMedia: z
    .object({
      instagram: optionalHttpUrlSchema,
      facebook: optionalHttpUrlSchema,
      youtube: optionalHttpUrlSchema,
      other: optionalHttpUrlSchema,
    })
    .optional(),
  isMsme: z.boolean().optional(),
  udyamNumber: z.string().optional(),
  isDpiitStartup: z.boolean().optional(),
  dpiitNumber: z.string().optional(),
});

export const institutionTypeSchema = z.enum([
  'iti',
  'polytechnic',
  'engineering',
  'vocational_training',
  'degree_college',
  'other',
]);

export const institutionProfileSchema = z.object({
  institutionName: z.string().min(2, 'Institution name is required'),
  institutionType: institutionTypeSchema.default('iti'),
  affiliation: z.string().min(2, 'Affiliation is required'),
  affiliationCode: z.string().optional(),
  establishmentYear: z.coerce.number().int().min(1900).max(2099).optional(),
  principalName: z.string().optional(),
  contactPerson: z.string().min(2, 'Contact person is required'),
  contactDesignation: z.string().optional(),
  contactEmail: z.string().email('Invalid email address').optional().or(z.literal('')),
  contactPhone: z.string().optional(),
  website: optionalHttpUrlSchema,
  address: z.string().min(5, 'Address is required'),
  city: z.string().optional(),
  district: z.string().optional(),
  state: z.string().optional(),
  stateCode: z.number().int().positive().nullable().optional(),
  districtId: z.guid().nullable().optional(),
  pincode: z.string().regex(/^\d{6}$/, 'Must be a 6-digit Indian PIN code').optional().or(z.literal('')),
  tradesOffered: z.array(z.string()).optional(),
  annualCapacity: z.coerce.number().int().nonnegative().optional(),
  placementBrochureUrl: optionalHttpUrlSchema,
  about: z.string().max(2000).optional(),
});

export const quickAddStudentSchema = z.object({
  studentName: z.string().trim().min(2, 'Student name is required').max(120),
  rollNumber: z.string().trim().min(1, 'Roll number is required').max(64),
  phone: z
    .string()
    .trim()
    .transform((val) => val.replace(/\D/g, '').slice(-10))
    .refine((val) => /^[6-9]\d{9}$/.test(val), 'Must be a valid 10-digit Indian mobile number'),
  stream: z.string().trim().max(120).optional(),
  passingYear: z.string().trim().regex(/^\d{4}$/, 'Passing year must be a 4-digit year').optional(),
});

export type InstitutionType = z.infer<typeof institutionTypeSchema>;
export type JobSeekerProfileInput = z.infer<typeof jobSeekerProfileSchema>;
export type BusinessProfileInput = z.infer<typeof businessProfileSchema>;
export type InstitutionProfileInput = z.infer<typeof institutionProfileSchema>;
export type QuickAddStudentInput = z.infer<typeof quickAddStudentSchema>;
