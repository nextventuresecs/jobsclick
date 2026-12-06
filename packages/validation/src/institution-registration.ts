import { z } from 'zod';
import { EmailAddressSchema, SendOtpSchema, VerifyOtpSchema } from './auth';
import { institutionTypeSchema } from './profiles';

const challenge = SendOtpSchema.pick({ language: true }).extend({
  turnstileToken: z.string().trim().min(1).max(2048),
});
const proof = z.object({ token: z.string().uuid() });
const otp = VerifyOtpSchema.shape.code;
const field = (max: number, min = 1) => z.string().trim().min(min).max(max);

export const institutionMobileSendSchema = challenge.extend({ phone: SendOtpSchema.shape.phone }).strict();
export const institutionMobileVerifySchema = z.strictObject({
  phone: SendOtpSchema.shape.phone,
  code: otp,
  consentVersion: field(32),
});
export const institutionEmailSendSchema = proof.extend(challenge.shape).extend({ email: EmailAddressSchema }).strict();
export const institutionEmailVerifySchema = proof.extend({ email: EmailAddressSchema, code: otp }).strict();
export const institutionOnboardingSchema = proof.extend({
  institutionName: field(255, 2),
  institutionType: institutionTypeSchema,
  affiliation: field(255, 2),
  contactPerson: field(255, 2),
}).strict();
export const institutionRegistrationProfileSchema = proof.extend({
  address: field(1000, 5),
  city: field(100),
  state: field(100),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/),
  logoUrl: z.url({ protocol: /^https$/ }).max(1000).optional(),
}).strict();
