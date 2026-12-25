'use client';
import React, { useState } from 'react';
import type { SeekerProfileData } from '../../data/sampleWorkspaces';
import type { SeekerFormData } from '../../components/workspaces/seeker/seekerFormTypes';
import { SeekerProfileV2 } from '../../components/workspaces/seeker/SeekerProfileV2';
const baseProfile: SeekerProfileData = {
  id: 'seeker-1',
  name: 'Rahul Sharma',
  phone: '',
  email: '',
  avatar: '',
  seekerType: 'individual',
  gender: 'Male',
  dob: '1999-05-14',
  address: '',
  city: 'Indore',
  district: 'Indore',
  state: 'Madhya Pradesh',
  pincode: '452001',
  qualification: 'ITI Electrician',
  institution: 'Govt. ITI Indore',
  graduationYear: '2021',
  experienceYears: 2,
  currentRole: 'Maintenance Electrician',
  experiences: [
    {
      id: 'exp-1',
      role: 'Maintenance Electrician',
      company: 'Tata Motors',
      isCurrent: true,
      description: 'Handled 3-phase wiring and motor maintenance.',
    },
  ],
  educations: [],
  certifications: [
    {
      id: 'cert-1',
      title: 'Industrial Wiring Safety',
      issuer: 'NSDC',
      issueYear: '2023',
      description: 'Safety compliance for electrical wiring.',
    },
  ],
  skills: ['Wiring', 'Tally'],
  languages: ['Hindi'],
  preferredCategories: ['manufacturing'],
  preferredLocations: ['Indore'],
  willingToRelocate: false,
  completionPercentage: 85,
  bio: 'Experienced industrial electrician.',
  apaarId: '',
  aadhaarLastFour: '',
  aadhaarVerified: false,
  isVerified: false,
  dpdpConsentGiven: true,
  isOnboardingComplete: true,
};

const baseFormData: SeekerFormData = {
  formCategories: ['manufacturing'],
  formName: 'Rahul Sharma',
  formPhotoUrl: '',
  formCoverUrl: '',
  formGender: 'Male',
  formDob: '1999-05-14',
  formSeekerType: 'individual',
  formAddress: '',
  formCity: 'Indore',
  formDistrict: 'Indore',
  formState: 'Madhya Pradesh',
  formStateCode: null,
  formDistrictId: null,
  formPincode: '452001',
  formQualification: 'ITI Electrician',
  formInstitution: 'Govt. ITI Indore',
  formGraduationYear: '2021',
  formExperienceYears: 2,
  formCurrentRole: 'Maintenance Electrician',
  formExperiences: [],
  formEducations: [],
  formCertifications: [],
  formSkillsInput: 'Wiring, Tally',
  formLanguagesInput: 'Hindi',
  formLocationsInput: 'Indore',
  formWillingToRelocate: false,
  formBio: 'Experienced industrial electrician.',
  formAadhaarLastFour: '',
  formApaarId: '',
  formDpdpConsent: true,
};


export default function Preview() {
 const [form,setForm]=useState(baseFormData);
 return <main className="mx-auto max-w-7xl p-4 sm:p-8"><SeekerProfileV2 userId="design-preview" profile={baseProfile} formData={form} updateField={(key,value)=>setForm(old=>({...old,[key]:value}))} onResetForm={()=>setForm(baseFormData)} onSave={async()=>{}} /></main>;
}
