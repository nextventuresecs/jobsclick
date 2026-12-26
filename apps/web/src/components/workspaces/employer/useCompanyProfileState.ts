'use client';

import { useState } from 'react';
import type { CompanyItem } from '../../../data/sampleCompanies';

type SocialMedia = NonNullable<CompanyItem['socialMedia']>;

export function useCompanyProfileState(initialCompany: CompanyItem) {
  const [formOrgName, setFormOrgName] = useState(initialCompany.name);
  const [formOwnership, setFormOwnership] = useState<CompanyItem['ownershipType']>(initialCompany.ownershipType);
  const [formPhone, setFormPhone] = useState(initialCompany.phone || '');
  const [formEmail, setFormEmail] = useState(initialCompany.email || '');
  const [formWebsite, setFormWebsite] = useState(initialCompany.website || '');
  const [formSector, setFormSector] = useState(initialCompany.sector);
  const [formYearReg, setFormYearReg] = useState(initialCompany.yearOfRegistration || '');
  const [formCommenceYear, setFormCommenceYear] = useState(initialCompany.commencementYear || '');
  const [formFounder, setFormFounder] = useState(initialCompany.founderOrDirector || '');
  const [formDesignation, setFormDesignation] = useState(initialCompany.designation || '');
  const [formDirectorPhoto, setFormDirectorPhoto] = useState(initialCompany.directorPhotoUrl || '');
  const [formKnowMyBusiness, setFormKnowMyBusiness] = useState(initialCompany.knowMyBusiness || initialCompany.description || '');
  const [formProductsBrief, setFormProductsBrief] = useState(initialCompany.productsBrief || '');
  const [formServicesBrief, setFormServicesBrief] = useState(initialCompany.servicesBrief || '');
  const [formAddress, setFormAddress] = useState(initialCompany.address);
  const [formCity, setFormCity] = useState(initialCompany.city);
  const [formDistrict, setFormDistrict] = useState(initialCompany.district);
  const [formState, setFormState] = useState(initialCompany.state);
  const [formStateCode, setFormStateCode] = useState<number | null>(initialCompany.stateCode ?? null);
  const [formDistrictId, setFormDistrictId] = useState<string | null>(initialCompany.districtId ?? null);
  const [formPincode, setFormPincode] = useState(initialCompany.pincode || '');
  const [formCompanySize, setFormCompanySize] = useState<CompanyItem['enterpriseSize']>(initialCompany.enterpriseSize);
  const [formIsMsme, setFormIsMsme] = useState(initialCompany.isMsme ?? false);
  const [formUdyamNumber, setFormUdyamNumber] = useState(initialCompany.udyamNumber || '');
  const [formIsDpiit, setFormIsDpiit] = useState(initialCompany.isDpiitStartup ?? false);
  const [formDpiitNumber, setFormDpiitNumber] = useState(initialCompany.dpiitNumber || '');
  const [socialMediaDraft, setSocialMediaDraft] = useState<SocialMedia>({});
  const socialMediaValue = (field: keyof SocialMedia) =>
    socialMediaDraft[field] ?? initialCompany.socialMedia?.[field] ?? '';
  const setSocialMediaValue = (field: keyof SocialMedia, value: string) =>
    setSocialMediaDraft((draft) => ({ ...draft, [field]: value }));

  const syncFromBusinessProfile = (busProfile: {
    companyName?: string;
    sector?: string;
    address?: string;
    city?: string;
    district?: string;
    state?: string;
    stateCode?: number | null;
    districtId?: string | null;
    pincode?: string | null;
    ownershipType?: string;
    companySize?: string;
    phone?: string;
    email?: string;
    website?: string;
    yearOfRegistration?: string;
    commencementYear?: string;
    founderOrDirector?: string;
    directorPhotoUrl?: string;
    designation?: string;
    knowMyBusiness?: string;
    productsBrief?: string;
    servicesBrief?: string;
    isMsme?: boolean;
    udyamNumber?: string;
    isDpiitStartup?: boolean;
    dpiitNumber?: string;
  }) => {
    if (busProfile.companyName) setFormOrgName(busProfile.companyName);
    if (busProfile.sector) setFormSector(busProfile.sector);
    if (busProfile.address) setFormAddress(busProfile.address);
    if (busProfile.city) setFormCity(busProfile.city);
    if (busProfile.district) setFormDistrict(busProfile.district);
    if (busProfile.state) setFormState(busProfile.state);
    if (busProfile.stateCode !== undefined) setFormStateCode(busProfile.stateCode);
    if (busProfile.districtId !== undefined) setFormDistrictId(busProfile.districtId);
    if (busProfile.pincode) setFormPincode(busProfile.pincode);
    if (busProfile.ownershipType) setFormOwnership(busProfile.ownershipType as CompanyItem['ownershipType']);
    if (busProfile.companySize) setFormCompanySize(busProfile.companySize as CompanyItem['enterpriseSize']);
    if (busProfile.phone !== undefined) setFormPhone(busProfile.phone);
    if (busProfile.email !== undefined) setFormEmail(busProfile.email);
    if (busProfile.website !== undefined) setFormWebsite(busProfile.website);
    if (busProfile.yearOfRegistration !== undefined) setFormYearReg(busProfile.yearOfRegistration);
    if (busProfile.commencementYear !== undefined) setFormCommenceYear(busProfile.commencementYear);
    if (busProfile.founderOrDirector !== undefined) setFormFounder(busProfile.founderOrDirector);
    if (busProfile.directorPhotoUrl !== undefined) setFormDirectorPhoto(busProfile.directorPhotoUrl);
    if (busProfile.designation !== undefined) setFormDesignation(busProfile.designation);
    if (busProfile.knowMyBusiness !== undefined) setFormKnowMyBusiness(busProfile.knowMyBusiness);
    if (busProfile.productsBrief !== undefined) setFormProductsBrief(busProfile.productsBrief);
    if (busProfile.servicesBrief !== undefined) setFormServicesBrief(busProfile.servicesBrief);
    if (busProfile.isMsme !== undefined) setFormIsMsme(busProfile.isMsme);
    if (busProfile.udyamNumber !== undefined) setFormUdyamNumber(busProfile.udyamNumber);
    if (busProfile.isDpiitStartup !== undefined) setFormIsDpiit(busProfile.isDpiitStartup);
    if (busProfile.dpiitNumber !== undefined) setFormDpiitNumber(busProfile.dpiitNumber);
  };

  const getUpdatedCompany = (prev: CompanyItem): CompanyItem => ({
    ...prev,
    name: formOrgName.trim(),
    ownershipType: formOwnership,
    phone: formPhone.trim(),
    email: formEmail.trim(),
    website: formWebsite.trim(),
    sector: formSector.trim(),
    yearOfRegistration: formYearReg.trim(),
    commencementYear: formCommenceYear.trim(),
    founderOrDirector: formFounder.trim(),
    designation: formDesignation.trim(),
    directorPhotoUrl: formDirectorPhoto.trim(),
    knowMyBusiness: formKnowMyBusiness.trim(),
    description: formKnowMyBusiness.trim(),
    productsBrief: formProductsBrief.trim(),
    servicesBrief: formServicesBrief.trim(),
    address: formAddress.trim(),
    city: formCity.trim(),
    district: formDistrict.trim(),
    state: formState.trim(),
    stateCode: formStateCode,
    districtId: formDistrictId,
    pincode: formPincode.trim(),
    enterpriseSize: formCompanySize,
    isMsme: formIsMsme,
    udyamNumber: formIsMsme ? formUdyamNumber.trim().toUpperCase() : '',
    isDpiitStartup: formIsDpiit,
    dpiitNumber: formIsDpiit ? formDpiitNumber.trim() : '',
    socialMedia: Object.keys(socialMediaDraft).length > 0
      ? {
        ...prev.socialMedia,
        ...Object.fromEntries(Object.entries(socialMediaDraft).map(([key, value]) => [key, value.trim()])),
      }
      : prev.socialMedia,
    verified: prev.verified,
    udyamVerified: prev.udyamNumber === (formIsMsme ? formUdyamNumber.trim().toUpperCase() : '') ? prev.udyamVerified : false,
  });

  return {
    formData: {
      formOrgName, setFormOrgName,
      formOwnership, setFormOwnership,
      formPhone, setFormPhone,
      formEmail, setFormEmail,
      formWebsite, setFormWebsite,
      formSector, setFormSector,
      formYearReg, setFormYearReg,
      formCommenceYear, setFormCommenceYear,
      formFounder, setFormFounder,
      formDesignation, setFormDesignation,
      formDirectorPhoto, setFormDirectorPhoto,
      formKnowMyBusiness, setFormKnowMyBusiness,
      formProductsBrief, setFormProductsBrief,
      formServicesBrief, setFormServicesBrief,
      formAddress, setFormAddress,
      formCity, setFormCity,
      formDistrict, setFormDistrict,
      formState, setFormState,
      formStateCode, setFormStateCode,
      formDistrictId, setFormDistrictId,
      formPincode, setFormPincode,
      formCompanySize, setFormCompanySize,
      formIsMsme, setFormIsMsme,
      formUdyamNumber, setFormUdyamNumber,
      formIsDpiit, setFormIsDpiit,
      formDpiitNumber, setFormDpiitNumber,
      formInstagram: socialMediaValue('instagram'),
      setFormInstagram: (value: string) => setSocialMediaValue('instagram', value),
      formFacebook: socialMediaValue('facebook'),
      setFormFacebook: (value: string) => setSocialMediaValue('facebook', value),
      formYoutube: socialMediaValue('youtube'),
      setFormYoutube: (value: string) => setSocialMediaValue('youtube', value),
      formOtherSocial: socialMediaValue('other'),
      setFormOtherSocial: (value: string) => setSocialMediaValue('other', value),
    },
    syncFromBusinessProfile,
    getUpdatedCompany,
    resetSocialMediaDraft: () => setSocialMediaDraft({}),
  };
}
