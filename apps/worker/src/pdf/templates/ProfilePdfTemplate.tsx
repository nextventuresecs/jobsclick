import React from 'react';
import { Document, Page, Text, View, StyleSheet, Link, Image } from '@react-pdf/renderer';
import {
  RESUME_ACCENT_HEX,
  RESUME_MAX_PROJECTS,
  RESUME_SECTION_ORDER,
  stripMarkdownForResume,
  type ResumeAccent,
  type ResumeLocale,
  type ResumePayload,
  type ResumeSectionKey,
  type ResumeSocialLink,
  type ResumeTemplate,
} from '@indian-job-portal/validation';

export interface EducationEntry {
  degree?: string;
  qualification?: string;
  institution: string;
  year?: string;
  passingYear?: string;
  description?: string;
}

export interface ExperienceEntry {
  title?: string;
  role?: string;
  company: string;
  location?: string;
  duration?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  description?: string;
}

export interface ProjectEntry {
  title: string;
  description?: string;
  externalUrl?: string;
  skills?: string[];
  period?: string;
}

export interface CertificationEntry {
  title: string;
  issuer: string;
  issueYear?: string;
  description?: string;
}

export interface ProfilePdfProps {
  seekerId?: string;
  brand?: 'JobsClick';
  locale?: ResumeLocale;
  logoDataUri?: string;
  photoDataUri?: string;
  fullName: string;
  headline?: string;
  seekerType?: string;
  city?: string;
  state?: string;
  experienceYears?: number;
  isVerified?: boolean;
  publicHandle?: string;
  publicProfileUrl?: string;
  socialLinks?: ResumeSocialLink[];
  contact?: {
    phone?: string;
    email?: string;
  };
  template?: ResumeTemplate;
  accent?: ResumeAccent;
  showWatermark?: boolean;
  showFooterBranding?: boolean;
  selectedSections?: ResumeSectionKey[];
  summary?: string;
  skills: string[];
  experience?: ExperienceEntry[];
  projects?: ProjectEntry[];
  education?: EducationEntry[];
  certifications?: CertificationEntry[];
  languages?: string[];
  verificationUrl?: string;
}

export const PDF_FONT_DEVANAGARI = 'Noto Sans Devanagari';
export const PDF_FONT_LATIN = 'Helvetica';

const DEVANAGARI_TOKEN_RE = /([\u0900-\u097F\u200C\u200D]+|\s+)/g;

/**
 * Splits mixed EN/HI strings into per-word Devanagari and Helvetica runs.
 * Splitting on whitespace prevents @react-pdf/textkit v3 from truncating trailing
 * glyphs across multi-word Devanagari runs when conjunct shaping shifts indices.
 */
function renderMixedText(value: string, bold = false): React.ReactNode {
  if (!value) return null;
  const weight = bold ? 700 : 400;
  const latinFont = bold ? 'Helvetica-Bold' : 'Helvetica';
  if (!/[\u0900-\u097F]/.test(value)) {
    return (
      <Text style={{ fontFamily: latinFont, fontWeight: weight }}>
        {value}
      </Text>
    );
  }
  const parts = value.split(DEVANAGARI_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    const isDeva = /[\u0900-\u097F]/.test(part);
    const isSpace = /^\s+$/.test(part);
    return (
      <Text
        key={idx}
        style={{
          fontFamily: isDeva ? PDF_FONT_DEVANAGARI : isSpace ? 'Helvetica' : latinFont,
          fontWeight: weight,
        }}
      >
        {part}
      </Text>
    );
  });
}

const LABELS: Record<
  ResumeLocale,
  {
    verified: string;
    present: string;
    yearsExp: (n: number) => string;
    fresher: string;
    summary: string;
    skills: string;
    experience: string;
    projects: string;
    education: string;
    certifications: string;
    languages: string;
    phoneLabel: string;
    emailLabel: string;
  }
> = {
  en: {
    verified: 'VERIFIED',
    present: 'Present',
    yearsExp: (n) => (n === 1 ? '1 yr experience' : `${n} yrs experience`),
    fresher: 'Fresher',
    summary: 'Summary',
    skills: 'Skills',
    experience: 'Experience',
    projects: 'Projects',
    education: 'Education',
    certifications: 'Certifications',
    languages: 'Languages',
    phoneLabel: 'Phone',
    emailLabel: 'Email',
  },
  hi: {
    verified: 'सत्यापित',
    present: 'वर्तमान',
    yearsExp: (n) => `${n} वर्ष का अनुभव`,
    fresher: 'फ्रेशर',
    summary: 'सारांश',
    skills: 'कौशल',
    experience: 'कार्य अनुभव',
    projects: 'परियोजनाएँ',
    education: 'शिक्षा',
    certifications: 'प्रमाणपत्र',
    languages: 'भाषाएँ',
    phoneLabel: 'फ़ोन',
    emailLabel: 'ईमेल',
  },
};

function sanitizePublicProfileUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || /\/seeker\//i.test(trimmed)) return undefined;
  if (!/\/p\/[^/\s?#]+/.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function createStyles(
  compact: boolean,
  locale: ResumeLocale,
  template: ResumeTemplate,
  accentHex: string,
) {
  const isModern = template === 'modern';
  const isMinimal = template === 'minimal';
  const headingColor = isMinimal ? '#0F172A' : accentHex;

  return StyleSheet.create({
    page: {
      fontFamily: PDF_FONT_LATIN,
      paddingTop: compact ? 24 : 30,
      paddingBottom: compact ? 38 : 44,
      paddingHorizontal: compact ? 30 : 36,
      backgroundColor: '#FFFFFF',
      color: '#0F172A',
      fontSize: compact ? 8.4 : 9,
      lineHeight: compact ? 1.32 : 1.38,
    },
    watermarkWrap: {
      position: 'absolute',
      top: 340,
      left: 0,
      right: 0,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.06,
    },
    watermarkText: {
      fontFamily: 'Helvetica-Bold',
      fontSize: 64,
      color: '#334155',
      transform: 'rotate(-28deg)',
      letterSpacing: 4,
    },
    header: {
      borderBottomWidth: isMinimal ? 1 : 1.5,
      borderBottomColor: isMinimal ? '#CBD5E1' : accentHex,
      borderBottomStyle: 'solid',
      borderLeftWidth: isModern ? 4 : 0,
      borderLeftColor: accentHex,
      borderLeftStyle: 'solid',
      paddingLeft: isModern ? 10 : 0,
      paddingBottom: compact ? 8 : 11,
      marginBottom: compact ? 9 : 13,
    },
    brandRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: compact ? 6 : 8,
    },
    logoImage: {
      height: 18,
      objectFit: 'contain',
    },
    brandFallback: {
      fontFamily: 'Helvetica-Bold',
      fontSize: 9.5,
      color: accentHex,
    },
    verifiedPill: {
      backgroundColor: '#ECFDF5',
      borderWidth: 0.75,
      borderColor: '#A7F3D0',
      borderStyle: 'solid',
      color: '#065F46',
      fontSize: 6.8,
      fontWeight: 700,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 3,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    photo: {
      width: compact ? 48 : 54,
      height: compact ? 48 : 54,
      borderRadius: isModern ? 8 : 27,
      objectFit: 'cover',
      borderWidth: 0.75,
      borderColor: '#CBD5E1',
      borderStyle: 'solid',
    },
    identityText: {
      flex: 1,
    },
    name: {
      fontSize: compact ? 16 : 19,
      fontWeight: 700,
      color: '#0F172A',
      lineHeight: 1.2,
      marginBottom: 2,
    },
    headline: {
      fontSize: compact ? 9.2 : 10,
      color: '#334155',
      marginBottom: 2.5,
    },
    metaLine: {
      fontSize: compact ? 7.6 : 8.1,
      color: '#475569',
      marginTop: 1,
    },
    socialRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 4,
    },
    socialLink: {
      fontFamily: 'Helvetica',
      fontSize: 7.4,
      color: accentHex,
      textDecoration: 'none',
    },
    section: {
      marginBottom: compact ? 8 : 10.5,
    },
    summaryBand: {
      backgroundColor: isModern ? '#F8FAFC' : '#FFFFFF',
      borderLeftWidth: isModern ? 2.5 : 0,
      borderLeftColor: accentHex,
      borderLeftStyle: 'solid',
      paddingHorizontal: isModern ? 8 : 0,
      paddingVertical: isModern ? 5 : 0,
    },
    sectionTitle: {
      fontSize: compact ? 7.8 : 8.2,
      fontWeight: 700,
      color: headingColor,
      textTransform: locale === 'hi' ? 'none' : 'uppercase',
      letterSpacing: locale === 'hi' ? 0 : 0.7,
      borderBottomWidth: 0.75,
      borderBottomColor: isMinimal ? '#E2E8F0' : '#E2E8F0',
      borderBottomStyle: 'solid',
      paddingBottom: 2,
      marginBottom: compact ? 4 : 5.5,
    },
    bodyText: {
      fontSize: compact ? 8 : 8.6,
      color: '#334155',
      lineHeight: compact ? 1.32 : 1.38,
    },
    skillsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    skillChip: {
      backgroundColor: isMinimal ? '#FFFFFF' : '#F8FAFC',
      borderWidth: 0.6,
      borderColor: isModern ? accentHex : '#CBD5E1',
      borderStyle: 'solid',
      color: '#0F172A',
      fontSize: compact ? 7.4 : 7.8,
      paddingHorizontal: 5.5,
      paddingVertical: 1.8,
      borderRadius: 3,
      marginRight: 4,
      marginBottom: 4,
    },
    entry: {
      marginBottom: compact ? 5 : 6.5,
    },
    entryHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: 8,
    },
    entryTitle: {
      fontSize: compact ? 8.5 : 9,
      fontWeight: 700,
      color: '#0F172A',
      flexGrow: 1,
      paddingRight: 8,
    },
    entryDate: {
      fontSize: compact ? 7.4 : 7.7,
      color: '#64748B',
      flexShrink: 0,
      textAlign: 'right',
    },
    entrySub: {
      fontSize: compact ? 7.8 : 8.2,
      color: '#475569',
      marginTop: 1,
    },
    entryDesc: {
      fontSize: compact ? 7.6 : 8,
      color: '#334155',
      marginTop: 1.8,
      lineHeight: compact ? 1.3 : 1.35,
    },
    entryLink: {
      fontFamily: 'Helvetica',
      fontSize: 7.2,
      color: accentHex,
      textDecoration: 'none',
      marginTop: 1.5,
    },
    footer: {
      position: 'absolute',
      bottom: compact ? 16 : 20,
      left: compact ? 30 : 36,
      right: compact ? 30 : 36,
      borderTopWidth: 0.6,
      borderTopColor: '#E2E8F0',
      borderTopStyle: 'solid',
      paddingTop: 4.5,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    footerBrand: {
      fontFamily: 'Helvetica',
      fontSize: 7.4,
      color: '#64748B',
    },
    footerLink: {
      fontFamily: 'Helvetica',
      fontSize: 7.4,
      color: accentHex,
      textDecoration: 'none',
    },
  });
}

export function resumePayloadToPdfProps(
  payload: ResumePayload,
  assets?: { logoDataUri?: string; photoDataUri?: string },
): ProfilePdfProps {
  return {
    brand: 'JobsClick',
    locale: payload.locale,
    logoDataUri: assets?.logoDataUri,
    photoDataUri: assets?.photoDataUri,
    fullName: payload.fullName,
    headline: payload.headline,
    city: payload.city,
    state: payload.state,
    experienceYears: payload.experienceYears,
    isVerified: payload.isVerified,
    publicHandle: payload.publicHandle,
    publicProfileUrl: payload.publicProfileUrl,
    socialLinks: payload.socialLinks,
    contact: payload.contact,
    template: payload.style.template,
    accent: payload.style.accent,
    showWatermark: payload.style.showWatermark,
    showFooterBranding: payload.style.showFooterBranding,
    selectedSections: payload.selectedSections,
    summary: payload.summary,
    skills: payload.skills,
    experience: payload.experience,
    projects: payload.projects.slice(0, RESUME_MAX_PROJECTS),
    education: payload.education,
    certifications: payload.certifications,
    languages: payload.languages,
  };
}

export const ProfilePdfTemplate = (
  props: ProfilePdfProps,
): React.ReactElement<React.ComponentProps<typeof Document>> => {
  const locale: ResumeLocale = props.locale === 'hi' ? 'hi' : 'en';
  const copy = LABELS[locale];
  const template: ResumeTemplate = props.template ?? 'classic';
  const accent: ResumeAccent = props.accent ?? 'terracotta';
  const accentHex = RESUME_ACCENT_HEX[accent];
  const showWatermark = props.showWatermark !== false;
  const showFooterBranding = props.showFooterBranding !== false;

  const enabledSections = new Set<ResumeSectionKey>(
    props.selectedSections && props.selectedSections.length > 0
      ? props.selectedSections
      : RESUME_SECTION_ORDER,
  );

  // Strip raw Markdown cleanly — ZERO silent "…" truncation anywhere
  const summaryText = enabledSections.has('summary')
    ? stripMarkdownForResume(props.summary)
    : '';
  const skillsList = enabledSections.has('skills')
    ? (props.skills ?? []).map((s) => s.trim()).filter(Boolean)
    : [];
  const experience = enabledSections.has('experience') ? (props.experience ?? []) : [];
  const projects = enabledSections.has('projects')
    ? (props.projects ?? []).slice(0, RESUME_MAX_PROJECTS)
    : [];
  const education = enabledSections.has('education') ? (props.education ?? []) : [];
  const certifications = enabledSections.has('certifications') ? (props.certifications ?? []) : [];
  const languagesList = enabledSections.has('languages')
    ? (props.languages ?? []).map((l) => l.trim()).filter(Boolean)
    : [];

  const totalEntries =
    experience.length + projects.length + education.length + certifications.length;
  const compact = totalEntries > 5 || summaryText.length > 360;
  const styles = createStyles(compact, locale, template, accentHex);

  const location = [props.city, props.state].map((s) => s?.trim()).filter(Boolean).join(', ');
  const expText =
    typeof props.experienceYears === 'number'
      ? props.experienceYears > 0
        ? copy.yearsExp(props.experienceYears)
        : copy.fresher
      : undefined;
  const metaParts = [location, expText].filter(Boolean);

  const contactParts: string[] = [];
  if (props.contact?.phone?.trim()) {
    contactParts.push(`${copy.phoneLabel}: ${props.contact.phone.trim()}`);
  }
  if (props.contact?.email?.trim()) {
    contactParts.push(`${copy.emailLabel}: ${props.contact.email.trim()}`);
  }

  const publicUrl = sanitizePublicProfileUrl(props.publicProfileUrl);
  const socialLinks = (props.socialLinks ?? []).slice(0, 6);

  return (
    <Document
      title={`${props.fullName || 'Candidate'} - JobsClick Resume`}
      author="JobsClick"
      subject="Digital CV"
    >
      <Page size="A4" style={styles.page}>
        {/* Faint Free-tier watermark (removed on Pro) */}
        {showWatermark ? (
          <View style={styles.watermarkWrap} fixed>
            <Text style={styles.watermarkText}>JobsClick</Text>
          </View>
        ) : null}

        {/* 1. HEADER: Real JobsClick Logo (kept on Free & Pro) + Photo + Identity + Social Links */}
        <View style={styles.header} wrap={false}>
          <View style={styles.brandRow}>
            {props.logoDataUri ? (
              <Image src={props.logoDataUri} style={styles.logoImage} />
            ) : (
              <Text style={styles.brandFallback}>JobsClick</Text>
            )}
            {props.isVerified === true ? (
              <Text style={styles.verifiedPill}>{renderMixedText(copy.verified, true)}</Text>
            ) : null}
          </View>

          <View style={styles.identityRow}>
            {props.photoDataUri ? (
              <Image src={props.photoDataUri} style={styles.photo} />
            ) : null}
            <View style={styles.identityText}>
              <Text style={styles.name}>{renderMixedText(props.fullName || '—', true)}</Text>
              {props.headline ? (
                <Text style={styles.headline}>{renderMixedText(props.headline)}</Text>
              ) : null}
              {metaParts.length > 0 ? (
                <Text style={styles.metaLine}>{renderMixedText(metaParts.join('  •  '))}</Text>
              ) : null}
              {contactParts.length > 0 ? (
                <Text style={styles.metaLine}>{renderMixedText(contactParts.join('  •  '))}</Text>
              ) : null}
              {socialLinks.length > 0 || publicUrl ? (
                <View style={styles.socialRow}>
                  {publicUrl ? (
                    <Link src={publicUrl} style={styles.socialLink}>
                      {publicUrl}
                    </Link>
                  ) : null}
                  {socialLinks.map((link, idx) => (
                    <Link key={idx} src={link.url} style={styles.socialLink}>
                      {link.platform.charAt(0).toUpperCase() + link.platform.slice(1)}
                    </Link>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* 2. SUMMARY */}
        {summaryText ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={40}>
              {renderMixedText(copy.summary, true)}
            </Text>
            <View style={styles.summaryBand}>
              <Text style={styles.bodyText}>{renderMixedText(summaryText)}</Text>
            </View>
          </View>
        ) : null}

        {/* 3. SKILLS */}
        {skillsList.length > 0 ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle} minPresenceAhead={40}>
              {renderMixedText(copy.skills, true)}
            </Text>
            <View style={styles.skillsWrap}>
              {skillsList.slice(0, 30).map((skill, idx) => (
                <Text key={idx} style={styles.skillChip}>
                  {renderMixedText(skill)}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {/* 4. EXPERIENCE */}
        {experience.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={48}>
              {renderMixedText(copy.experience, true)}
            </Text>
            {experience.map((exp, idx) => {
              const role = (exp.role || exp.title || '').trim();
              const dateRange =
                exp.duration ||
                [exp.startDate, exp.isCurrent ? copy.present : exp.endDate]
                  .filter(Boolean)
                  .join(' – ');
              const subLine = [exp.company, exp.location].filter(Boolean).join(' • ');
              const desc = stripMarkdownForResume(exp.description);
              return (
                <View key={idx} style={styles.entry} wrap={false}>
                  <View style={styles.entryHeader}>
                    <Text style={styles.entryTitle}>{renderMixedText(role, true)}</Text>
                    {dateRange ? (
                      <Text style={styles.entryDate}>{renderMixedText(dateRange)}</Text>
                    ) : null}
                  </View>
                  {subLine ? <Text style={styles.entrySub}>{renderMixedText(subLine)}</Text> : null}
                  {desc ? <Text style={styles.entryDesc}>{renderMixedText(desc)}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* 5. PROJECTS (up to 3 owner-selected) */}
        {projects.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={48}>
              {renderMixedText(copy.projects, true)}
            </Text>
            {projects.map((proj, idx) => {
              const desc = stripMarkdownForResume(proj.description);
              const techLine =
                proj.skills && proj.skills.length > 0 ? proj.skills.slice(0, 8).join(', ') : '';
              return (
                <View key={idx} style={styles.entry} wrap={false}>
                  <View style={styles.entryHeader}>
                    <Text style={styles.entryTitle}>{renderMixedText(proj.title, true)}</Text>
                    {proj.period ? (
                      <Text style={styles.entryDate}>{renderMixedText(proj.period)}</Text>
                    ) : null}
                  </View>
                  {techLine ? (
                    <Text style={styles.entrySub}>{renderMixedText(techLine)}</Text>
                  ) : null}
                  {desc ? <Text style={styles.entryDesc}>{renderMixedText(desc)}</Text> : null}
                  {proj.externalUrl ? (
                    <Link src={proj.externalUrl} style={styles.entryLink}>
                      {proj.externalUrl}
                    </Link>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* 6. EDUCATION */}
        {education.length > 0 ? (
          <View style={styles.section} wrap={education.length > 3}>
            <Text style={styles.sectionTitle} minPresenceAhead={48}>
              {renderMixedText(copy.education, true)}
            </Text>
            {education.map((edu, idx) => {
              const qual = (edu.qualification || edu.degree || '').trim();
              const yr = (edu.passingYear || edu.year || '').trim();
              const desc = stripMarkdownForResume(edu.description);
              return (
                <View key={idx} style={styles.entry} wrap={false}>
                  <View style={styles.entryHeader}>
                    <Text style={styles.entryTitle}>{renderMixedText(qual, true)}</Text>
                    {yr ? <Text style={styles.entryDate}>{renderMixedText(yr)}</Text> : null}
                  </View>
                  {edu.institution ? (
                    <Text style={styles.entrySub}>{renderMixedText(edu.institution)}</Text>
                  ) : null}
                  {desc ? <Text style={styles.entryDesc}>{renderMixedText(desc)}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* 7. CERTIFICATIONS */}
        {certifications.length > 0 ? (
          <View style={styles.section} wrap={certifications.length > 3}>
            <Text style={styles.sectionTitle} minPresenceAhead={48}>
              {renderMixedText(copy.certifications, true)}
            </Text>
            {certifications.map((cert, idx) => {
              const desc = stripMarkdownForResume(cert.description);
              return (
                <View key={idx} style={styles.entry} wrap={false}>
                  <View style={styles.entryHeader}>
                    <Text style={styles.entryTitle}>{renderMixedText(cert.title, true)}</Text>
                    {cert.issueYear ? (
                      <Text style={styles.entryDate}>{renderMixedText(cert.issueYear)}</Text>
                    ) : null}
                  </View>
                  {cert.issuer ? (
                    <Text style={styles.entrySub}>{renderMixedText(cert.issuer)}</Text>
                  ) : null}
                  {desc ? <Text style={styles.entryDesc}>{renderMixedText(desc)}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* 8. LANGUAGES */}
        {languagesList.length > 0 ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle} minPresenceAhead={36}>
              {renderMixedText(copy.languages, true)}
            </Text>
            <Text style={styles.bodyText}>
              {renderMixedText(languagesList.join('  •  '))}
            </Text>
          </View>
        ) : null}

        {/* FOOTER: Branding shown on Free only; Pro removes footer branding (keeps header logo) */}
        {showFooterBranding || publicUrl ? (
          <View style={styles.footer} fixed>
            <Text style={styles.footerBrand}>
              {showFooterBranding ? 'JobsClick' : ''}
            </Text>
            {publicUrl ? (
              <Link src={publicUrl} style={styles.footerLink}>
                {publicUrl}
              </Link>
            ) : null}
          </View>
        ) : null}
      </Page>
    </Document>
  );
};
