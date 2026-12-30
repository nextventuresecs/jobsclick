import type {
  SeekerExperience,
  SeekerEducation,
  SeekerCertification,
} from '@indian-job-portal/validation';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';

export interface SeekerFormData {
  formCategories?: SeekerProfileData['preferredCategories'];
  formName: string;
  formPhotoUrl: string;
  formCoverUrl: string;
  formGender: SeekerProfileData['gender'];
  formDob: string;
  formSeekerType: SeekerProfileData['seekerType'];
  formAddress: string;
  formCity: string;
  formDistrict: string;
  formState: string;
  formStateCode: number | null;
  formDistrictId: string | null;
  formPincode: string;
  formQualification: string;
  formInstitution: string;
  formGraduationYear: string;
  formExperienceYears: number;
  formCurrentRole: string;
  formExperiences: SeekerExperience[];
  formEducations: SeekerEducation[];
  formCertifications: SeekerCertification[];
  formSkillsInput: string;
  formLanguagesInput: string;
  formLocationsInput: string;
  formWillingToRelocate: boolean;
  formBio: string;
  formHeadline?: string;
  formEmploymentType?: string;
  formEmploymentTypes?: string[];
  formWorkMode?: string;
  formWorkModes?: string[];
  formNoticePeriod?: string;
  formSocialLinks?: Record<string, string>;
  formAadhaarLastFour: string;
  formApaarId: string;
  formDpdpConsent: boolean;
}
