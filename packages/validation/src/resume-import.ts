import { z } from 'zod';

export const RESUME_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_RESUME_MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export const resumeImportStatusSchema = z.enum([
  'queued',
  'processing',
  'ready',
  'failed',
  'cancelled',
  'applied',
  'expired',
]);
export type ResumeImportStatus = z.infer<typeof resumeImportStatusSchema>;

export const parsedResumeSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().min(2).max(120).optional(),
  headline: z.string().trim().max(160).optional(),
  experienceYears: z.number().min(0).max(60).optional(),
  qualification: z.string().trim().max(160).optional(),
  institution: z.string().trim().max(160).optional(),
  graduationYear: z.string().regex(/^\d{4}$/).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
  bio: z.string().trim().max(1000).optional(),
  isScannedOrEmpty: z.boolean().default(false),
});
export type ParsedResumeData = z.infer<typeof parsedResumeSchema>;

/**
 * Checks raw header bytes for genuine PDF (%PDF-) or DOCX (PK\x03\x04 ZIP header).
 */
export function detectResumeKindFromMagicBytes(
  bytes: Uint8Array,
): 'pdf' | 'docx' | null {
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d    // -
  ) {
    return 'pdf';
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 && // P
    bytes[1] === 0x4b && // K
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    return 'docx';
  }
  return null;
}

const AADHAAR_REGEX = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
const PAN_REGEX = /\b[A-Z]{5}\d{4}[A-Z]\b/gi;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?:\+?\d[\d\s\-()]{8,}\d)/g;

const KNOWN_SKILLS = [
  'Electrical Wiring',
  'Wiring',
  'PLC',
  'CNC',
  'Welding',
  'Fitting',
  'Machinist',
  'AutoCAD',
  'Tally',
  'Excel',
  'GST',
  'Accounting',
  'Sales',
  'Driving',
  'Forklift',
  'Logistics',
  'Python',
  'JavaScript',
  'TypeScript',
  'React',
  'Node.js',
  'SQL',
  'Java',
  'Safety',
  'Maintenance',
  'Hindi Typing',
  'English Typing',
];

const KNOWN_CITIES = [
  'Indore',
  'Bhopal',
  'Ujjain',
  'Pithampur',
  'Pune',
  'Mumbai',
  'Bengaluru',
  'Bangalore',
  'Delhi',
  'Noida',
  'Gurugram',
  'Hyderabad',
  'Chennai',
  'Ahmedabad',
  'Jaipur',
  'Surat',
  'Lucknow',
  'Nagpur',
  'Nashik',
];

/**
 * Strips ID numbers (Aadhaar, PAN), emails, and phone numbers from raw resume text
 * BEFORE deterministic field extraction. Treats all input strictly as inert data.
 */
export function stripSensitiveResumeIdentifiers(rawText: string): string {
  return rawText
    .replace(AADHAAR_REGEX, '')
    .replace(PAN_REGEX, '')
    .replace(EMAIL_REGEX, '')
    .replace(PHONE_REGEX, '');
}

/**
 * Option A deterministic rule-based resume parser (zero cost, in-house).
 * Never extracts Aadhaar, PAN, phone, or email.
 */
export function parseResumeTextDeterministically(rawText: string): ParsedResumeData {
  const cleaned = stripSensitiveResumeIdentifiers(rawText).replace(/\r\n/g, '\n');
  const trimmed = cleaned.trim();

  if (trimmed.length < 25) {
    return parsedResumeSchema.parse({ skills: [], isScannedOrEmpty: true });
  }

  const lines = trimmed
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length >= 2 && line.length <= 120);

  // Full name heuristic: first clean alphabetic line (2–4 words, no colon/digit)
  const nameLine = lines
    .slice(0, 5)
    .find((line) => /^[A-Za-z][A-Za-z\s.]{2,48}$/.test(line) && line.split(/\s+/).length >= 2 && line.split(/\s+/).length <= 4);

  // City heuristic
  const lower = trimmed.toLowerCase();
  const city = KNOWN_CITIES.find((c) => new RegExp(`\\b${c.toLowerCase()}\\b`).test(lower));

  // Years of experience heuristic
  const expMatch = trimmed.match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience|exp)/i);
  const experienceYears = expMatch ? Math.min(60, Number(expMatch[1])) : undefined;

  // Qualification heuristic
  const qualMatch = trimmed.match(/\b(ITI(?:\s+[A-Za-z]+)?|Diploma(?:\s+in\s+[A-Za-z\s]+)?|B\.?Tech|B\.?E\.?|B\.?Sc|B\.?Com|M\.?Tech|MCA|MBA|12th|10th)\b/i);
  const qualification = qualMatch ? qualMatch[0].trim().slice(0, 120) : undefined;

  // Graduation year heuristic (only 4-digit year 1980–2030)
  const yearMatch = trimmed.match(/\b(19[89]\d|20[0-2]\d|2030)\b/);
  const graduationYear = yearMatch ? yearMatch[1] : undefined;

  // Skills matched strictly against curated list (immune to prompt injection)
  const skills: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    if (lower.includes(skill.toLowerCase()) && !skills.includes(skill)) {
      skills.push(skill);
    }
  }

  return parsedResumeSchema.parse({
    fullName: nameLine,
    city,
    experienceYears,
    qualification,
    graduationYear,
    skills: skills.slice(0, 25),
    isScannedOrEmpty: false,
  });
}
