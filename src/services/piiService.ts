import {
  computeBlindIndex,
  decryptOptionalString,
  decryptString,
  encryptOptionalString,
  encryptString,
} from './cryptoService';

export function maskName(name: string | null | undefined): string {
  if (!name || !name.trim()) return '';
  return name
    .trim()
    .split(/\s+/)
    .map((part) => (part.length <= 1 ? '*' : `${part[0]}${'*'.repeat(Math.min(part.length - 1, 5))}`))
    .join(' ');
}

export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.trim()) return '';
  const clean = email.trim();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const visible = local.length > 2 ? local.slice(0, 2) : local[0];
  return `${visible}***@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone || !phone.trim()) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

export function maskDateOfBirth(dob: string | null | undefined): string | null {
  if (!dob || !dob.trim()) return null;
  const trimmed = dob.trim();
  const yearMatch = trimmed.match(/^(\d{4})-/);
  if (yearMatch) {
    return `${yearMatch[1]}-**-**`;
  }
  return '****-**-**';
}

export interface AdmissionWriteInput {
  studentName: string;
  dateOfBirth: string | null;
  gender: string | null;
  applyingForGrade: string;
  academicYear: string;
  parentName: string;
  relationship: string;
  email: string;
  phone: string;
  alternatePhone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  isHostelRequired: boolean;
  isTransportRequired: boolean;
  previousSchool: string | null;
  comments: string | null;
}

export async function encryptAdmissionInput(input: AdmissionWriteInput) {
  const [
    studentName,
    dateOfBirth,
    parentName,
    email,
    emailHash,
    phone,
    phoneHash,
    alternatePhone,
    address,
    previousSchool,
    comments,
  ] = await Promise.all([
    encryptString(input.studentName),
    encryptOptionalString(input.dateOfBirth),
    encryptString(input.parentName),
    encryptString(input.email),
    computeBlindIndex(input.email, 'email'),
    encryptString(input.phone),
    computeBlindIndex(input.phone, 'phone'),
    encryptOptionalString(input.alternatePhone),
    encryptOptionalString(input.address),
    encryptOptionalString(input.previousSchool),
    encryptOptionalString(input.comments),
  ]);

  return {
    studentName,
    dateOfBirth,
    gender: input.gender,
    applyingForGrade: input.applyingForGrade,
    academicYear: input.academicYear,
    parentName,
    relationship: input.relationship,
    email,
    emailHash,
    phone,
    phoneHash,
    alternatePhone,
    address,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    isHostelRequired: input.isHostelRequired,
    isTransportRequired: input.isTransportRequired,
    previousSchool,
    comments,
  };
}

export async function formatAdmissionRecord<T extends Record<string, any>>(
  record: T,
  mode: 'masked' | 'full'
) {
  const [
    studentName,
    dateOfBirth,
    parentName,
    email,
    phone,
    alternatePhone,
    address,
    previousSchool,
    comments,
    notes,
  ] = await Promise.all([
    decryptString(String(record.studentName ?? '')),
    decryptOptionalString(record.dateOfBirth),
    decryptString(String(record.parentName ?? '')),
    decryptString(String(record.email ?? '')),
    decryptString(String(record.phone ?? '')),
    decryptOptionalString(record.alternatePhone),
    decryptOptionalString(record.address),
    decryptOptionalString(record.previousSchool),
    decryptOptionalString(record.comments),
    decryptOptionalString(record.notes),
  ]);

  if (mode === 'masked') {
    return {
      ...record,
      studentName: maskName(studentName),
      dateOfBirth: maskDateOfBirth(dateOfBirth),
      parentName: maskName(parentName),
      email: maskEmail(email),
      phone: maskPhone(phone),
      alternatePhone: alternatePhone ? maskPhone(alternatePhone) : null,
      address: address ? '[Protected — open record to view]' : null,
      previousSchool: previousSchool ? '[Protected]' : null,
      comments: comments ? '[Protected — open record to view]' : null,
      notes,
      isMasked: true,
    };
  }

  return {
    ...record,
    studentName,
    dateOfBirth,
    parentName,
    email,
    phone,
    alternatePhone,
    address,
    previousSchool,
    comments,
    notes,
    isMasked: false,
  };
}

export interface ContactWriteInput {
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}

export async function encryptContactInput(input: ContactWriteInput) {
  const [fullName, email, emailHash, phone, phoneHash, subject, message] = await Promise.all([
    encryptString(input.fullName),
    encryptString(input.email),
    computeBlindIndex(input.email, 'email'),
    encryptString(input.phone),
    computeBlindIndex(input.phone, 'phone'),
    encryptString(input.subject),
    encryptString(input.message),
  ]);

  return {
    fullName,
    email,
    emailHash,
    phone,
    phoneHash,
    subject,
    message,
  };
}

export async function formatContactRecord<T extends Record<string, any>>(
  record: T,
  mode: 'masked' | 'full'
) {
  const [fullName, email, phone, subject, message, replyNotes] = await Promise.all([
    decryptString(String(record.fullName ?? '')),
    decryptString(String(record.email ?? '')),
    decryptString(String(record.phone ?? '')),
    decryptString(String(record.subject ?? '')),
    decryptString(String(record.message ?? '')),
    decryptOptionalString(record.replyNotes),
  ]);

  if (mode === 'masked') {
    return {
      ...record,
      fullName: maskName(fullName),
      email: maskEmail(email),
      phone: maskPhone(phone),
      subject,
      message: message.length > 48 ? `${message.slice(0, 48)}… [open record]` : message,
      replyNotes,
      isMasked: true,
    };
  }

  return {
    ...record,
    fullName,
    email,
    phone,
    subject,
    message,
    replyNotes,
    isMasked: false,
  };
}

export interface FacilityWriteInput {
  facilityType: string;
  parentName: string;
  studentName: string;
  grade: string;
  phone: string;
  email: string;
  details: string;
}

export async function encryptFacilityInput(input: FacilityWriteInput) {
  const cleanEmail = input.email?.trim() || null;
  const [parentName, studentName, phone, phoneHash, email, emailHash, details] = await Promise.all([
    encryptString(input.parentName),
    encryptString(input.studentName),
    encryptString(input.phone),
    computeBlindIndex(input.phone, 'phone'),
    cleanEmail ? encryptString(cleanEmail) : Promise.resolve(null),
    cleanEmail ? computeBlindIndex(cleanEmail, 'email') : Promise.resolve(null),
    encryptString(input.details),
  ]);

  return {
    facilityType: input.facilityType,
    parentName,
    studentName,
    grade: input.grade,
    phone,
    phoneHash,
    email,
    emailHash,
    details,
  };
}

export async function formatFacilityRecord<T extends Record<string, any>>(
  record: T,
  mode: 'masked' | 'full'
) {
  const [parentName, studentName, phone, email, details, notes] = await Promise.all([
    decryptString(String(record.parentName ?? '')),
    decryptString(String(record.studentName ?? '')),
    decryptString(String(record.phone ?? '')),
    decryptOptionalString(record.email),
    decryptString(String(record.details ?? '')),
    decryptOptionalString(record.notes),
  ]);

  if (mode === 'masked') {
    return {
      ...record,
      parentName: maskName(parentName),
      studentName: maskName(studentName),
      phone: maskPhone(phone),
      email: email ? maskEmail(email) : null,
      details: details.length > 48 ? `${details.slice(0, 48)}… [open record]` : details,
      notes,
      isMasked: true,
    };
  }

  return {
    ...record,
    parentName,
    studentName,
    phone,
    email,
    details,
    notes,
    isMasked: false,
  };
}

export async function encryptRouteSensitiveFields(input: {
  driverPhone?: string | null;
}) {
  return {
    driverPhone: await encryptOptionalString(input.driverPhone),
  };
}

export async function formatRouteSensitiveFields<T extends Record<string, any>>(
  route: T,
  maskStaffPhone: boolean
) {
  const driverPhone = await decryptOptionalString(route.driverPhone);
  return {
    ...route,
    driverPhone: maskStaffPhone && driverPhone ? maskPhone(driverPhone) : driverPhone,
  };
}
