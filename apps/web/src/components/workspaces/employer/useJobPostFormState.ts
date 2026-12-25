'use client';

import { useState } from 'react';
import type { IndustryCategory, EmploymentType, ExperienceLevel } from '@indian-job-portal/validation';
import type { CompanyItem } from '../../../data/sampleCompanies';

export function useJobPostFormState(company: CompanyItem) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<IndustryCategory>('manufacturing');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('Full-time');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Fresher');
  const [workShift, setWorkShift] = useState<string>('Day Shift');
  const [qualification, setQualification] = useState<string>('ITI / Trade Certificate');
  const [plantLocation, setPlantLocation] = useState(company.address);
  const [jobCity, setJobCity] = useState(company.city);
  const [jobDistrict, setJobDistrict] = useState(company.district);
  const [jobState, setJobState] = useState(company.state);
  const [jobStateCode, setJobStateCode] = useState<number | null>(company.stateCode ?? null);
  const [jobDistrictId, setJobDistrictId] = useState<string | null>(company.districtId ?? null);
  const [salaryMin, setSalaryMin] = useState(0);
  const [salaryMax, setSalaryMax] = useState(0);
  const [openings, setOpenings] = useState(1);
  const [skillsInput, setSkillsInput] = useState('');
  const [description, setDescription] = useState('');
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [successNotice, setSuccessNotice] = useState('');

  const syncLocationFromCompany = (next: {
    address?: string;
    city?: string;
    district?: string;
    state?: string;
    stateCode?: number | null;
    districtId?: string | null;
  }) => {
    if (next.address && !plantLocation) setPlantLocation(next.address);
    if (next.city && !jobCity) setJobCity(next.city);
    if (next.district && !jobDistrict) setJobDistrict(next.district);
    if (next.state && !jobState) setJobState(next.state);
    if (next.stateCode && jobStateCode === null) setJobStateCode(next.stateCode);
    if (next.districtId && jobDistrictId === null) setJobDistrictId(next.districtId);
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setSkillsInput('');
    setSalaryMin(0);
    setSalaryMax(0);
    setOpenings(1);
    setFormErrors([]);
  };

  return {
    title, setTitle,
    category, setCategory,
    employmentType, setEmploymentType,
    experienceLevel, setExperienceLevel,
    workShift, setWorkShift,
    qualification, setQualification,
    plantLocation, setPlantLocation,
    jobCity, setJobCity,
    jobDistrict, setJobDistrict,
    jobState, setJobState,
    jobStateCode, setJobStateCode,
    jobDistrictId, setJobDistrictId,
    salaryMin, setSalaryMin,
    salaryMax, setSalaryMax,
    openings, setOpenings,
    skillsInput, setSkillsInput,
    description, setDescription,
    formErrors, setFormErrors,
    successNotice, setSuccessNotice,
    syncLocationFromCompany,
    resetForm,
  };
}
