import type { SeekerProfileData } from '../../../data/sampleWorkspaces';

export interface SeekerFormData {
  formCategories?: SeekerProfileData['preferredCategories'];
  formName: string;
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
  formSkillsInput: string;
  formLanguagesInput: string;
  formLocationsInput: string;
  formWillingToRelocate: boolean;
  formBio: string;
  formAadhaarLastFour: string;
  formApaarId: string;
  formDpdpConsent: boolean;
}
