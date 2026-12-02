/**
 * Central School Settings Loader
 * Merges live SchoolSettings database record with static SCHOOL_CONFIG defaults.
 */

import prisma from '../db/prisma';
import { SCHOOL_CONFIG } from '../config/school';
import { PRINCIPAL_DATA } from '../data/principal';

export interface EffectiveSchoolSettings {
  schoolName: string;
  hindiName: string;
  tagLine: string;
  establishedYear: number;
  udiseCode: string;
  principalName: string;
  affiliationStatus: string;
  addressFormatted: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  primaryPhone: string;
  secondaryPhone: string;
  email: string;
  principalEmail: string;
  admissionsEmail: string;
  officeHours: string;
  academicSession: string;
  activeGrades: string;
  whatsappNumber: string;
  whatsappUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  instagramUrl: string;
  mapEmbedUrl: string | null;
}

export async function getSchoolSettings(): Promise<EffectiveSchoolSettings> {
  const fallback: EffectiveSchoolSettings = {
    schoolName: SCHOOL_CONFIG.name,
    hindiName: SCHOOL_CONFIG.hindiName,
    tagLine: SCHOOL_CONFIG.tagline,
    establishedYear: SCHOOL_CONFIG.establishedYear,
    udiseCode: SCHOOL_CONFIG.udiseCode,
    principalName: PRINCIPAL_DATA.name,
    affiliationStatus: SCHOOL_CONFIG.affiliationStatus,
    addressFormatted: SCHOOL_CONFIG.address.formatted,
    addressLine1: `${SCHOOL_CONFIG.address.village}, ${SCHOOL_CONFIG.address.block}`,
    addressLine2: `${SCHOOL_CONFIG.address.district} District`,
    city: SCHOOL_CONFIG.address.district,
    district: SCHOOL_CONFIG.address.district,
    state: SCHOOL_CONFIG.address.state,
    pincode: SCHOOL_CONFIG.address.pincode,
    primaryPhone: SCHOOL_CONFIG.contact.phonePrimary,
    secondaryPhone: SCHOOL_CONFIG.contact.phoneSecondary,
    email: SCHOOL_CONFIG.contact.emailGeneral,
    principalEmail: SCHOOL_CONFIG.contact.emailPrincipal,
    admissionsEmail: SCHOOL_CONFIG.contact.emailAdmissions,
    officeHours: SCHOOL_CONFIG.contact.officeHours,
    academicSession: SCHOOL_CONFIG.academic.currentSession,
    activeGrades: SCHOOL_CONFIG.gradeSpan,
    whatsappNumber: SCHOOL_CONFIG.contact.whatsapp,
    whatsappUrl: SCHOOL_CONFIG.socials.whatsapp,
    facebookUrl: SCHOOL_CONFIG.socials.facebook,
    youtubeUrl: SCHOOL_CONFIG.socials.youtube,
    instagramUrl: SCHOOL_CONFIG.socials.instagram,
    mapEmbedUrl: null,
  };

  try {
    const db = await prisma.schoolSettings.findUnique({
      where: { id: 'settings-singleton' },
    });
    if (!db) return fallback;

    const cleanWa = db.whatsappNumber.replace(/[^\d]/g, '');
    return {
      schoolName: db.schoolName,
      hindiName: db.hindiName,
      tagLine: db.tagLine,
      establishedYear: db.establishedYear,
      udiseCode: SCHOOL_CONFIG.udiseCode,
      principalName: PRINCIPAL_DATA.name,
      affiliationStatus: db.affiliationStatus,
      addressFormatted: `${db.addressLine1}, ${db.district} District, ${db.state} — ${db.pincode}`,
      addressLine1: db.addressLine1,
      addressLine2: db.addressLine2,
      city: db.city,
      district: db.district,
      state: db.state,
      pincode: db.pincode,
      primaryPhone: db.primaryPhone,
      secondaryPhone: db.secondaryPhone,
      email: db.email,
      principalEmail: db.principalEmail,
      admissionsEmail: db.admissionsEmail,
      officeHours: db.officeHours,
      academicSession: db.academicSession,
      activeGrades: db.activeGrades,
      whatsappNumber: db.whatsappNumber,
      whatsappUrl: cleanWa ? `https://wa.me/${cleanWa}` : SCHOOL_CONFIG.socials.whatsapp,
      facebookUrl: db.facebookUrl || SCHOOL_CONFIG.socials.facebook,
      youtubeUrl: db.youtubeUrl || SCHOOL_CONFIG.socials.youtube,
      instagramUrl: db.instagramUrl || SCHOOL_CONFIG.socials.instagram,
      mapEmbedUrl: db.mapEmbedUrl || null,
    };
  } catch {
    return fallback;
  }
}
